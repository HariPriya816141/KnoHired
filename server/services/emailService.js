const BREVO_EMAIL_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const API_TIMEOUT_MS = 10_000;
const BREVO_MESSAGE_ID_PATTERN = /^<[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?>$/;

const capturedMessages = [];
let testTransportOverride;
let testFetchOverride;

const CONNECTION_ERROR_CODES = new Set([
  "ECONNECTION", "ESOCKET", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH",
  "ENOTFOUND", "EDNS", "EAI_AGAIN", "EPIPE", "UND_ERR_CONNECT_TIMEOUT",
]);
const TIMEOUT_ERROR_CODES = new Set(["ETIMEDOUT", "ESOCKETTIMEDOUT", "ABORT_ERR"]);
const TLS_ERROR_CODES = new Set([
  "ETLS", "ERR_TLS_CERT_ALTNAME_INVALID", "DEPTH_ZERO_SELF_SIGNED_CERT",
  "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "CERT_REVOKED", "CERT_SIGNATURE_FAILURE",
  "CERT_UNTRUSTED", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "ERR_SSL_WRONG_VERSION_NUMBER", "ERR_SSL_PROTOCOL_ERROR",
]);
const SAFE_LOG_CODES = new Set([
  "EAUTH", ...CONNECTION_ERROR_CODES, ...TIMEOUT_ERROR_CODES, ...TLS_ERROR_CODES,
  "EMAIL_DELIVERY_DISABLED", "INVALID_PROVIDER_RESPONSE",
]);

function getMode(env = process.env) {
  return env.EMAIL_MODE || (env.NODE_ENV === "production" ? "api" : env.NODE_ENV === "test" ? "test" : "console");
}

function parseSender(sender) {
  const value = String(sender || "").trim();
  const bracketedAddress = value.match(/<([^<>]+)>\s*$/);
  const email = (bracketedAddress ? bracketedAddress[1] : value).trim();
  const name = bracketedAddress ? value.slice(0, bracketedAddress.index).trim().replace(/^"|"$/g, "") : "KnoHired";
  if (/[\r\n]/.test(value) || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email)) {
    throw new Error("EMAIL_FROM must contain a valid sender email address.");
  }
  return { email, ...(name ? { name } : {}) };
}

function validateApplicationUrl(env) {
  if (typeof env.APP_URL !== "string" || !env.APP_URL.trim()) {
    if (env.NODE_ENV === "production") throw new Error("APP_URL is required in production to create verification and recovery links.");
    return;
  }
  try {
    const appUrl = new URL(env.APP_URL);
    if (appUrl.username || appUrl.password || !["http:", "https:"].includes(appUrl.protocol)) throw new Error();
    if (env.NODE_ENV === "production" && appUrl.protocol !== "https:") throw new Error();
  } catch {
    throw new Error(env.NODE_ENV === "production"
      ? "APP_URL must be a valid HTTPS application URL without embedded credentials."
      : "APP_URL must be a valid application URL without embedded credentials.");
  }
}

function validateEmailConfiguration(env = process.env) {
  const mode = getMode(env);
  if (env.NODE_ENV === "production" && env.EMAIL_MODE !== "api") {
    throw new Error("Production email configuration requires EMAIL_MODE=api.");
  }
  if (mode === "test" && env.NODE_ENV !== "test") {
    throw new Error("Test email mode is only available when NODE_ENV=test.");
  }
  if (mode === "console") {
    if (env.NODE_ENV === "production") throw new Error("Console email mode is unavailable in production.");
    return true;
  }
  if (mode === "test") return true;
  if (mode !== "api") throw new Error("EMAIL_MODE must be console, test, or api.");

  const required = ["BREVO_API_KEY", "EMAIL_FROM"];
  if (env.NODE_ENV === "production") required.push("APP_URL");
  const missing = required.filter(name => typeof env[name] !== "string" || !env[name].trim());
  if (missing.length) throw new Error(`Brevo API configuration is incomplete. Set: ${missing.join(", ")}.`);

  parseSender(env.EMAIL_FROM);
  validateApplicationUrl(env);
  return true;
}

function getSafeEmailErrorDetails(error) {
  const candidateCodes = [error?.code, error?.originalCode, error?.cause?.code, error?.originalError?.code]
    .filter(code => typeof code === "string");
  const statusCode = Number.isInteger(error?.statusCode) && error.statusCode >= 100 && error.statusCode <= 599
    ? error.statusCode
    : undefined;
  const knownTlsCode = candidateCodes.find(code => TLS_ERROR_CODES.has(code) && code !== "ETLS");
  const knownCode = knownTlsCode
    || candidateCodes.find(code => TLS_ERROR_CODES.has(code))
    || candidateCodes.find(code => SAFE_LOG_CODES.has(code))
    || (error?.code === "INVALID_PROVIDER_RESPONSE" ? error.code : undefined);

  let category = "unknown";
  if (error?.category === "delivery_disabled") {
    category = "delivery_disabled";
  } else if (error?.code === "INVALID_PROVIDER_RESPONSE") {
    category = "malformed_response";
  } else if (error?.name === "AbortError" || error?.name === "TimeoutError" || candidateCodes.some(code => TIMEOUT_ERROR_CODES.has(code))) {
    category = "timeout";
  } else if (candidateCodes.some(code => TLS_ERROR_CODES.has(code))) {
    category = "tls";
  } else if (statusCode === 401 || statusCode === 403) {
    category = "api_authentication";
  } else if (candidateCodes.includes("EAUTH")) {
    category = "smtp_authentication";
  } else if (candidateCodes.some(code => CONNECTION_ERROR_CODES.has(code))) {
    category = "connection";
  } else if (statusCode !== undefined) {
    category = "provider_rejection";
  }

  return {
    category,
    ...(knownCode ? { code: knownCode } : {}),
    ...(statusCode !== undefined ? { providerStatusCode: statusCode } : {}),
  };
}

function logEmailFailure(action, error) {
  console.error(`${action} email could not be sent.`, getSafeEmailErrorDetails(error));
}

function createDeliveryDisabledError() {
  const error = new Error("Email delivery is disabled in this environment.");
  error.category = "delivery_disabled";
  error.code = "EMAIL_DELIVERY_DISABLED";
  return error;
}

function createProviderError(statusCode) {
  const error = new Error("Brevo API request failed.");
  error.statusCode = statusCode;
  return error;
}

function createInvalidProviderResponseError() {
  const error = new Error("Brevo API returned an invalid success response.");
  error.code = "INVALID_PROVIDER_RESPONSE";
  return error;
}

function createTestTransport() {
  return {
    sendMail: async message => {
      capturedMessages.push({ ...message });
      return { accepted: [message.to], messageId: `test-${capturedMessages.length}` };
    },
  };
}

function getTestFetch() {
  return testFetchOverride || globalThis.fetch;
}

async function sendWithBrevoApi(message) {
  validateEmailConfiguration();
  const fetchImpl = getTestFetch();
  if (typeof fetchImpl !== "function") throw new Error("A compatible Node.js fetch implementation is required.");

  const sender = parseSender(process.env.EMAIL_FROM);
  const recipient = { email: message.to };
  if (message.recipientName) recipient.name = message.recipientName;
  const payload = {
    sender,
    to: [recipient],
    subject: message.subject,
    htmlContent: message.html,
    textContent: message.text,
  };

  let response;
  try {
    response = await fetchImpl(BREVO_EMAIL_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": process.env.BREVO_API_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
  } catch (error) {
    if (error?.name === "AbortError" || error?.name === "TimeoutError") {
      const timeoutError = new Error("Brevo API request timed out.");
      timeoutError.code = "ETIMEDOUT";
      throw timeoutError;
    }
    throw error;
  }

  if (!response || !Number.isInteger(response.status) || response.status < 100 || response.status > 599) {
    throw createInvalidProviderResponseError();
  }
  if (response.status !== 201) throw createProviderError(response.status);

  let providerResponse;
  try {
    providerResponse = await response.json();
  } catch {
    throw createInvalidProviderResponseError();
  }
  const messageId = providerResponse?.messageId;
  const validMessageId = typeof messageId === "string"
    && messageId.length <= 998
    && BREVO_MESSAGE_ID_PATTERN.test(messageId);
  if (!providerResponse || typeof providerResponse !== "object" || Array.isArray(providerResponse)
    || Object.keys(providerResponse).some(key => key !== "messageId") || !validMessageId) {
    throw createInvalidProviderResponseError();
  }

  // Do not return or log Brevo's message identifier or response body.
  return { accepted: [message.to] };
}

async function deliver(message) {
  if (testTransportOverride) return testTransportOverride.sendMail(message);
  const mode = getMode();

  if (mode === "test") return createTestTransport().sendMail(message);
  if (mode === "console") {
    // Email bodies contain one-time action tokens. Never write their contents to logs.
    console.info("Development email preview suppressed; email delivery is disabled.");
    throw createDeliveryDisabledError();
  }
  if (mode === "api") return sendWithBrevoApi(message);
  throw new Error("EMAIL_MODE must be console, test, or api.");
}

function setTestTransportOverride(transport) {
  if (process.env.NODE_ENV !== "test") throw new Error("Test transport overrides are only available in test mode.");
  if (!transport || typeof transport.sendMail !== "function") throw new Error("A valid test transport is required.");
  testTransportOverride = transport;
}

function clearTestTransportOverride() {
  if (process.env.NODE_ENV !== "test") throw new Error("Test transport overrides are only available in test mode.");
  testTransportOverride = undefined;
}

function setTestFetchOverride(fetchImpl) {
  if (process.env.NODE_ENV !== "test") throw new Error("Test HTTP overrides are only available in test mode.");
  if (typeof fetchImpl !== "function") throw new Error("A valid test HTTP client is required.");
  testFetchOverride = fetchImpl;
}

function clearTestFetchOverride() {
  if (process.env.NODE_ENV !== "test") throw new Error("Test HTTP overrides are only available in test mode.");
  testFetchOverride = undefined;
}

function createActionUrl(route, token) {
  const appUrl = process.env.APP_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173");
  if (!appUrl) throw new Error("APP_URL must be configured.");
  const parsedAppUrl = new URL(appUrl);
  if (parsedAppUrl.username || parsedAppUrl.password || !["http:", "https:"].includes(parsedAppUrl.protocol)) {
    throw new Error("APP_URL must be a valid application origin.");
  }
  if (process.env.NODE_ENV === "production" && parsedAppUrl.protocol !== "https:") {
    throw new Error("APP_URL must use HTTPS in production.");
  }
  const url = new URL(route, appUrl.endsWith("/") ? appUrl : `${appUrl}/`);
  // Keep the token in the fragment so it is not sent in the initial HTTP request.
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function messageOptions({ to, name, subject, route, token, actionLabel, instruction }) {
  const link = createActionUrl(route, token);
  const recipientName = String(name || "").replace(/[\r\n]/g, " ").slice(0, 60);
  const greeting = recipientName ? `Hello ${recipientName},` : "Hello,";
  return {
    from: process.env.EMAIL_FROM || "KnoHired <no-reply@example.test>",
    to,
    recipientName,
    subject,
    text: `${greeting}\n\n${instruction}\n\n${actionLabel}: ${link}\n\nThis link expires soon. If you did not request this, you can ignore this email.`,
    html: `<p>${escapeHtml(greeting)}</p><p>${escapeHtml(instruction)}</p><p><a href="${escapeHtml(link)}">${escapeHtml(actionLabel)}</a></p><p>This link expires soon. If you did not request this, you can ignore this email.</p>`,
  };
}

async function sendVerificationEmail({ to, name, token }) {
  return deliver(messageOptions({
    to, name, token, route: "/verify-email", actionLabel: "Verify email",
    subject: "Verify your KnoHired email",
    instruction: "Use this link to verify your email address and finish setting up your account.",
  }));
}

async function sendPasswordResetEmail({ to, name, token }) {
  return deliver(messageOptions({
    to, name, token, route: "/reset-password", actionLabel: "Reset password",
    subject: "Reset your KnoHired password",
    instruction: "Use this link to choose a new password for your account.",
  }));
}

function getCapturedMessages() {
  return capturedMessages.map(message => ({ ...message }));
}

function clearCapturedMessages() {
  capturedMessages.length = 0;
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  getCapturedMessages,
  clearCapturedMessages,
  validateEmailConfiguration,
  getSafeEmailErrorDetails,
  logEmailFailure,
  setTestTransportOverride,
  clearTestTransportOverride,
  setTestFetchOverride,
  clearTestFetchOverride,
};
