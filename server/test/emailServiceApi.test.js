const assert = require("node:assert/strict");
const { afterEach, describe, it } = require("node:test");
const emailService = require("../services/emailService");

const environmentKeys = ["NODE_ENV", "EMAIL_MODE", "BREVO_API_KEY", "EMAIL_FROM", "APP_URL"];
const originalEnvironment = Object.fromEntries(environmentKeys.map(key => [key, process.env[key]]));

function configureApi({ apiKey = "synthetic-api-key-never-log", mode = "api" } = {}) {
  process.env.NODE_ENV = "test";
  process.env.EMAIL_MODE = mode;
  process.env.BREVO_API_KEY = apiKey;
  process.env.EMAIL_FROM = "KnoHired <sender@example.invalid>";
  process.env.APP_URL = "https://knohired.example.invalid";
}

function successResponse(messageId = "<201798300811.5787683@relay.domain.com>") {
  return { ok: true, status: 201, json: async () => ({ messageId }) };
}

async function captureFailure(operation) {
  const previousError = console.error;
  const logs = [];
  console.error = (...args) => logs.push(args);
  try {
    await operation();
  } catch (error) {
    emailService.logEmailFailure("Test", error);
  } finally {
    console.error = previousError;
  }
  return JSON.stringify(logs);
}

afterEach(() => {
  emailService.clearTestFetchOverride();
  emailService.clearTestTransportOverride();
  for (const key of environmentKeys) {
    if (originalEnvironment[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnvironment[key];
  }
});

describe("Brevo transactional email API", { concurrency: false }, () => {
  it("submits the existing message content to the official endpoint with the required headers", async () => {
    configureApi();
    let call;
    emailService.setTestFetchOverride(async (url, options) => {
      call = { url, options };
      return successResponse();
    });

    const result = await emailService.sendVerificationEmail({
      to: "recipient@example.invalid",
      name: "Test Recipient",
      token: "verification-token-never-log",
    });

    assert.equal(call.url, "https://api.brevo.com/v3/smtp/email");
    assert.equal(call.options.method, "POST");
    assert.equal(call.options.redirect, "error");
    assert.deepEqual(call.options.headers, {
      accept: "application/json",
      "api-key": "synthetic-api-key-never-log",
      "content-type": "application/json",
    });
    assert.ok(call.options.signal instanceof AbortSignal);
    assert.ok(call.options.signal.aborted === false);
    const payload = JSON.parse(call.options.body);
    assert.deepEqual(payload.sender, { email: "sender@example.invalid", name: "KnoHired" });
    assert.deepEqual(payload.to, [{ email: "recipient@example.invalid", name: "Test Recipient" }]);
    assert.equal(payload.subject, "Verify your KnoHired email");
    assert.match(payload.textContent, /verification-token-never-log/);
    assert.match(payload.htmlContent, /Verify email/);
    assert.deepEqual(result, { accepted: ["recipient@example.invalid"] });
    assert.doesNotMatch(JSON.stringify(result), /messageId|verification-token/);
  });

  it("fails before making a request when the API key is missing", async () => {
    configureApi({ apiKey: "" });
    let requestCount = 0;
    emailService.setTestFetchOverride(async () => { requestCount += 1; return successResponse(); });
    await assert.rejects(
      emailService.sendPasswordResetEmail({ to: "recipient@example.invalid", token: "reset-token" }),
      /BREVO_API_KEY/
    );
    assert.equal(requestCount, 0);
  });

  it("classifies authentication failures without reading or logging provider response content", async () => {
    configureApi();
    let bodyRead = false;
    emailService.setTestFetchOverride(async () => ({
      ok: false,
      status: 401,
      json: async () => { bodyRead = true; return { message: "private API key rejected" }; },
    }));
    const logs = await captureFailure(() => emailService.sendVerificationEmail({
      to: "private-recipient@example.invalid", token: "private-verification-token",
    }));
    assert.equal(bodyRead, false);
    assert.match(logs, /api_authentication/);
    assert.match(logs, /401/);
    assert.doesNotMatch(logs, /synthetic-api-key|private-recipient|private-verification-token|private API key rejected/);
  });

  it("classifies provider rejection using only its numeric HTTP status", async () => {
    configureApi();
    emailService.setTestFetchOverride(async () => ({
      ok: false,
      status: 422,
      json: async () => ({ message: "private recipient or provider detail" }),
    }));
    const logs = await captureFailure(() => emailService.sendPasswordResetEmail({
      to: "private-recipient@example.invalid", token: "private-reset-token",
    }));
    assert.match(logs, /provider_rejection/);
    assert.match(logs, /422/);
    assert.doesNotMatch(logs, /synthetic-api-key|private-recipient|private-reset-token|private recipient or provider detail/);
  });

  it("rejects every non-201 status, even when its response has a valid messageId", async () => {
    for (const status of [200, 202]) {
      configureApi();
      emailService.setTestFetchOverride(async () => ({
        ok: true,
        status,
        json: async () => ({ messageId: "<201798300811.5787683@relay.domain.com>" }),
      }));
      await assert.rejects(
        emailService.sendVerificationEmail({ to: "recipient@example.invalid", token: "verification-token" })
      );
    }
  });

  it("rejects HTTP 204 without attempting to parse an empty response body", async () => {
    configureApi();
    let bodyRead = false;
    emailService.setTestFetchOverride(async () => ({
      ok: true,
      status: 204,
      json: async () => { bodyRead = true; throw new Error("empty response"); },
    }));
    await assert.rejects(emailService.sendPasswordResetEmail({ to: "recipient@example.invalid", token: "reset-token" }));
    assert.equal(bodyRead, false);
  });

  it("rejects HTTP 201 with an empty body", async () => {
    configureApi();
    emailService.setTestFetchOverride(async () => ({
      ok: true,
      status: 201,
      json: async () => { throw new SyntaxError("Unexpected end of JSON input"); },
    }));
    await assert.rejects(emailService.sendVerificationEmail({ to: "recipient@example.invalid", token: "token" }));
  });

  it("requires a non-empty Brevo messageId in the documented format", async () => {
    const invalidBodies = [
      null,
      {},
      { messageId: null },
      { messageId: "" },
      { messageId: 201798300811 },
      { messageId: "201798300811.5787683@relay.domain.com" },
      { messageId: "<missing-domain>" },
      { messageId: "<bad@domain..com>" },
      { messageId: "<bad\u0000@domain.com>" },
      { messageId: "<201798300811.5787683@relay.domain.com>", extra: "unexpected" },
    ];

    for (const body of invalidBodies) {
      configureApi();
      emailService.setTestFetchOverride(async () => ({ ok: true, status: 201, json: async () => body }));
      await assert.rejects(
        emailService.sendVerificationEmail({ to: "recipient@example.invalid", token: "verification-token" })
      );
    }
  });

  it("does not log malformed provider response content when validation fails", async () => {
    configureApi();
    emailService.setTestFetchOverride(async () => ({
      ok: true,
      status: 201,
      json: async () => ({ messageId: "private-message-id recipient@example.invalid token-secret" }),
    }));
    const logs = await captureFailure(() => emailService.sendVerificationEmail({
      to: "recipient@example.invalid", token: "token-secret",
    }));
    assert.match(logs, /malformed_response/);
    assert.match(logs, /INVALID_PROVIDER_RESPONSE/);
    assert.doesNotMatch(logs, /private-message-id|recipient@example.invalid|token-secret|synthetic-api-key/);
  });

  it("classifies network timeouts safely and does not retry", async () => {
    configureApi();
    let requestCount = 0;
    emailService.setTestFetchOverride(async () => {
      requestCount += 1;
      throw Object.assign(new Error("private request details"), { name: "TimeoutError", code: "ABORT_ERR" });
    });
    const logs = await captureFailure(() => emailService.sendVerificationEmail({
      to: "private-recipient@example.invalid", token: "private-verification-token",
    }));
    assert.equal(requestCount, 1);
    assert.match(logs, /timeout/);
    assert.match(logs, /ETIMEDOUT/);
    assert.doesNotMatch(logs, /synthetic-api-key|private-recipient|private-verification-token|private request details/);
  });

  it("rejects malformed success responses and logs no response body or message identifier", async () => {
    configureApi();
    emailService.setTestFetchOverride(async () => ({
      ok: true,
      status: 201,
      json: async () => ["private recipient@example.invalid reset-token"],
    }));
    const logs = await captureFailure(() => emailService.sendPasswordResetEmail({
      to: "recipient@example.invalid", token: "reset-token",
    }));
    assert.match(logs, /malformed_response/);
    assert.match(logs, /INVALID_PROVIDER_RESPONSE/);
    assert.doesNotMatch(logs, /synthetic-api-key|recipient@example.invalid|reset-token/);
  });

  it("rejects invalid JSON from a successful provider response without exposing parser errors", async () => {
    configureApi();
    emailService.setTestFetchOverride(async () => ({ ok: true, status: 201, json: async () => { throw new Error("private parser/provider response"); } }));
    const logs = await captureFailure(() => emailService.sendVerificationEmail({ to: "recipient@example.invalid", token: "secret-token" }));
    assert.match(logs, /INVALID_PROVIDER_RESPONSE/);
    assert.doesNotMatch(logs, /private parser|secret-token|synthetic-api-key|recipient@example.invalid/);
  });
});
