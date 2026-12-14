const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { getSafeEmailErrorDetails, logEmailFailure } = require("../services/emailService");

const approvedCategories = new Set([
  "api_authentication", "smtp_authentication", "connection", "tls", "timeout",
  "provider_rejection", "malformed_response", "delivery_disabled", "unknown",
]);
const approvedCodes = new Set([
  "EAUTH", "ECONNECTION", "ESOCKET", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH",
  "ENOTFOUND", "EDNS", "EAI_AGAIN", "EPIPE", "ETIMEDOUT", "ESOCKETTIMEDOUT", "ABORT_ERR",
  "UND_ERR_CONNECT_TIMEOUT", "EMAIL_DELIVERY_DISABLED", "INVALID_PROVIDER_RESPONSE",
  "ERR_TLS_CERT_ALTNAME_INVALID", "DEPTH_ZERO_SELF_SIGNED_CERT", "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID", "CERT_REVOKED", "CERT_SIGNATURE_FAILURE", "CERT_UNTRUSTED",
  "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_GET_ISSUER_CERT", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "ERR_SSL_WRONG_VERSION_NUMBER", "ERR_SSL_PROTOCOL_ERROR",
]);

function unsafeError(fields = {}) {
  const error = new Error("private response body, key-value, email@example.invalid, and token-value");
  Object.assign(error, fields);
  error.response = "provider text with email@example.invalid and token-value";
  error.headers = { "api-key": "private-api-key" };
  error.requestBody = "private email body and reset token";
  return error;
}

describe("sanitized email provider diagnostics", () => {
  const cases = [
    ["API authentication failure", { statusCode: 401, code: "private-auth-message" }, "api_authentication", undefined],
    ["API access denied", { statusCode: 403 }, "api_authentication", undefined],
    ["connection failure", { code: "ECONNRESET" }, "connection", "ECONNRESET"],
    ["direct certificate-chain failure", { code: "UNABLE_TO_GET_ISSUER_CERT_LOCALLY" }, "tls", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY"],
    ["nested certificate-chain failure", { cause: { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE", message: "private" } }, "tls", "UNABLE_TO_VERIFY_LEAF_SIGNATURE"],
    ["wrapped certificate-chain failure", { code: "ESOCKET", originalCode: "SELF_SIGNED_CERT_IN_CHAIN" }, "tls", "SELF_SIGNED_CERT_IN_CHAIN"],
    ["expired certificate", { code: "CERT_HAS_EXPIRED" }, "tls", "CERT_HAS_EXPIRED"],
    ["self-signed certificate", { code: "DEPTH_ZERO_SELF_SIGNED_CERT" }, "tls", "DEPTH_ZERO_SELF_SIGNED_CERT"],
    ["invalid certificate hostname", { code: "ERR_TLS_CERT_ALTNAME_INVALID" }, "tls", "ERR_TLS_CERT_ALTNAME_INVALID"],
    ["timeout", { name: "TimeoutError", code: "ABORT_ERR" }, "timeout", "ABORT_ERR"],
    ["provider rejection", { statusCode: 429 }, "provider_rejection", undefined],
    ["unknown error", { code: "PRIVATE_PROVIDER_CODE" }, "unknown", undefined],
  ];

  for (const [label, fields, category, code] of cases) {
    it(`classifies ${label} without retaining raw details`, () => {
      const details = getSafeEmailErrorDetails(unsafeError(fields));
      assert.equal(details.category, category);
      assert.equal(details.code, code);
      assert.ok(approvedCategories.has(details.category));
      if (details.code) assert.ok(approvedCodes.has(details.code));
      assert.ok(Object.keys(details).every(key => ["category", "code", "providerStatusCode"].includes(key)));
      if (fields.statusCode) assert.equal(details.providerStatusCode, fields.statusCode);
      if (fields.code === "INVALID_PROVIDER_RESPONSE") assert.equal(details.category, "malformed_response");

      const previousError = console.error;
      let logArguments;
      console.error = (...args) => { logArguments = args; };
      try {
        logEmailFailure("API diagnostic test", unsafeError(fields));
      } finally {
        console.error = previousError;
      }
      assert.deepEqual(logArguments[1], details);
      assert.doesNotMatch(JSON.stringify(logArguments), /private response|key-value|email@example|token-value|private-api-key|private email body|private-auth-message/i);
    });
  }

  it("keeps unknown TLS-like codes unknown and omits them from logs", () => {
    const details = getSafeEmailErrorDetails(unsafeError({ code: "ERR_TLS_PRIVATE_TOKEN_SHOULD_NOT_LOG" }));
    assert.deepEqual(details, { category: "unknown" });
    const previousError = console.error;
    let logArguments;
    console.error = (...args) => { logArguments = args; };
    try {
      logEmailFailure("API diagnostic test", unsafeError({ code: "ERR_TLS_PRIVATE_TOKEN_SHOULD_NOT_LOG" }));
    } finally {
      console.error = previousError;
    }
    assert.deepEqual(logArguments, ["API diagnostic test email could not be sent.", { category: "unknown" }]);
    assert.doesNotMatch(JSON.stringify(logArguments), /PRIVATE_TOKEN|private-api-key|token-value/i);
  });
});
