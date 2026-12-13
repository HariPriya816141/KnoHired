const nodemailer = require("nodemailer");

const capturedMessages = [];
let cachedTransport;
let testTransportOverride;

const CONNECTION_ERROR_CODES = new Set([
  "ECONNECTION", "ESOCKET", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH",
  "ENOTFOUND", "EDNS", "EAI_AGAIN", "EPIPE",
]);
const TIMEOUT_ERROR_CODES = new Set(["ETIMEDOUT", "ESOCKETTIMEDOUT"]);
const TLS_ERROR_CODES = new Set([
  "ETLS", "ERR_TLS_CERT_ALTNAME_INVALID", "DEPTH_ZERO_SELF_SIGNED_CERT",
  "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "CERT_REVOKED", "CERT_SIGNATURE_FAILURE",
  "CERT_UNTRUSTED", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "ERR_SSL_WRONG_VERSION_NUMBER", "ERR_SSL_PROTOCOL_ERROR",
]);
const SAFE_LOG_CODES = new Set([
  "EAUTH", "ETLS", ...CONNECTION_ERROR_CODES, ...TIMEOUT_ERROR_CODES,
  "EENVELOPE", "EMESSAGE", ...TLS_ERROR_CODES,
]);

function getMode(env = process.env) {
  return env.EMAIL_MODE || (env.NODE_ENV === "production" ? "smtp" : env.NODE_ENV === "test" ? "test" : "console");
}

function validateEmailConfiguration(env = process.env) {
  if (env.NODE_ENV !== "production") return true;

  if (env.EMAIL_MODE !== "smtp") {
    throw new Error("Production email configuration requires EMAIL_MODE=smtp.");
  }

  const required = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM"];
  const missing = required.filter(name => typeof env[name] !== "string" || !env[name].trim());
  if (missing.length) {
    throw new Error(`Production SMTP configuration is incomplete. Set: ${missing.join(", ")}.`);
  }

  if (!/^\d+$/.test(env.SMTP_PORT)) {
    throw new Error("SMTP_PORT must be an integer between 1 and 65535.");
  }
  const port = Number(env.SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be an integer between 1 and 65535.");
  }
  if (/[\s/\\]/.test(env.SMTP_HOST)) {
    throw new Error("SMTP_HOST must be a hostname or IP address without a protocol or path.");
  }
  if (env.SMTP_SECURE !== undefined && !["true", "false"].includes(env.SMTP_SECURE.toLowerCase())) {
    throw new Error("SMTP_SECURE must be true or false when provided.");
  }
  const secure = env.SMTP_SECURE?.toLowerCase() === "true";
  if ((port === 465 && env.SMTP_SECURE?.toLowerCase() === "false") || (secure && port !== 465)) {
    throw new Error("SMTP_SECURE must match the selected SMTP_PORT (465 uses implicit TLS; other ports use STARTTLS).");
  }

  const sender = env.EMAIL_FROM.trim();
  const bracketedAddress = sender.match(/<([^<>]+)>\s*$/);
  const senderAddress = (bracketedAddress ? bracketedAddress[1] : sender).trim();
  if (/[\r\n]/.test(sender) || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(senderAddress)) {
    throw new Error("EMAIL_FROM must contain a valid sender email address.");
  }

  if (typeof env.APP_URL !== "string" || !env.APP_URL.trim()) {
    throw new Error("APP_URL is required in production to create verification and recovery links.");
  }
  try {
    const appUrl = new URL(env.APP_URL);
    if (appUrl.protocol !== "https:" || appUrl.username || appUrl.password) throw new Error();
  } catch {
    throw new Error("APP_URL must be a valid HTTPS application URL without embedded credentials.");
  }
  return true;
}

function getSafeEmailErrorDetails(error) {
  // Nodemailer replaces an underlying TLS error's `code` with ETLS/ESOCKET and
  // preserves the original Node/OpenSSL code as `originalCode` when available.
  const candidateCodes = [error?.code, error?.originalCode, error?.cause?.code, error?.originalError?.code]
    .filter(code => typeof code === "string");
  const knownTlsCode = candidateCodes.find(code => TLS_ERROR_CODES.has(code) && code !== "ETLS");
  const knownCode = knownTlsCode
    || candidateCodes.find(code => TLS_ERROR_CODES.has(code))
    || candidateCodes.find(code => SAFE_LOG_CODES.has(code));
  const hasTlsCode = candidateCodes.some(code => TLS_ERROR_CODES.has(code));
  const responseCode = Number.isInteger(error?.responseCode) && error.responseCode >= 400 && error.responseCode <= 599
    ? error.responseCode
    : undefined;

  let category = "unknown";
  if (candidateCodes.includes("EAUTH") || [530, 534, 535, 538].includes(responseCode)) {
    category = "smtp_authentication";
  } else if (hasTlsCode) {
    category = "tls";
  } else if (candidateCodes.some(code => TIMEOUT_ERROR_CODES.has(code))) {
    category = "timeout";
  } else if (candidateCodes.some(code => CONNECTION_ERROR_CODES.has(code))) {
    category = "connection";
  } else if (responseCode !== undefined) {
    category = "provider_rejection";
  } else if (candidateCodes.some(code => code === "EENVELOPE" || code === "EMESSAGE")) {
    category = "message_rejection";
  }

  return {
    category,
    ...(knownCode ? { code: knownCode } : {}),
    ...(responseCode !== undefined ? { smtpResponseCode: responseCode } : {}),
  };
}

function logEmailFailure(action, error) {
  const details = getSafeEmailErrorDetails(error);
  console.error(`${action} email could not be sent.`, details);
}

function createTransport() {
  const mode = getMode();
  if (mode === "test") {
    if (process.env.NODE_ENV === "production") throw new Error("Test email mode is unavailable in production.");
    return {
      sendMail: async message => {
        capturedMessages.push({ ...message });
        return { accepted: [message.to], messageId: `test-${capturedMessages.length}` };
      },
    };
  }

  if (mode === "console") {
    if (process.env.NODE_ENV === "production") throw new Error("Console email mode is unavailable in production.");
    return {
      sendMail: async message => {
        console.info(`[development email preview]\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}`);
        return { accepted: [message.to], messageId: `development-${Date.now()}` };
      },
    };
  }

  if (mode !== "smtp") throw new Error("EMAIL_MODE must be console, test, or smtp.");

  validateEmailConfiguration();

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const from = process.env.EMAIL_FROM;
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !from) {
    throw new Error("SMTP_HOST, SMTP_PORT, and EMAIL_FROM must be configured.");
  }
  if (Boolean(process.env.SMTP_USER) !== Boolean(process.env.SMTP_PASS)) {
    throw new Error("SMTP_USER and SMTP_PASS must be configured together.");
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465,
    requireTLS: port !== 465,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {}),
  });
}

function getTransport() {
  if (testTransportOverride) return testTransportOverride;
  if (!cachedTransport) cachedTransport = createTransport();
  return cachedTransport;
}

function setTestTransportOverride(transport) {
  if (process.env.NODE_ENV !== "test") throw new Error("Test transport overrides are only available in test mode.");
  if (!transport || typeof transport.sendMail !== "function") throw new Error("A valid test transport is required.");
  testTransportOverride = transport;
}

function clearTestTransportOverride() {
  if (process.env.NODE_ENV !== "test") throw new Error("Test transport overrides are only available in test mode.");
  testTransportOverride = undefined;
  cachedTransport = undefined;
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
  const greetingName = String(name || "").replace(/[\r\n]/g, " ").slice(0, 60);
  const greeting = greetingName ? `Hello ${greetingName},` : "Hello,";
  return {
    from: process.env.EMAIL_FROM || "KnoHired <no-reply@example.test>",
    to,
    subject,
    text: `${greeting}\n\n${instruction}\n\n${actionLabel}: ${link}\n\nThis link expires soon. If you did not request this, you can ignore this email.`,
    html: `<p>${escapeHtml(greeting)}</p><p>${escapeHtml(instruction)}</p><p><a href="${escapeHtml(link)}">${escapeHtml(actionLabel)}</a></p><p>This link expires soon. If you did not request this, you can ignore this email.</p>`,
  };
}

async function sendVerificationEmail({ to, name, token }) {
  return getTransport().sendMail(messageOptions({
    to, name, token, route: "/verify-email", actionLabel: "Verify email",
    subject: "Verify your KnoHired email",
    instruction: "Use this link to verify your email address and finish setting up your account.",
  }));
}

async function sendPasswordResetEmail({ to, name, token }) {
  return getTransport().sendMail(messageOptions({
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
};
