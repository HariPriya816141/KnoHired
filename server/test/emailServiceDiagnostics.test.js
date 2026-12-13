const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { getSafeEmailErrorDetails, logEmailFailure } = require("../services/emailService");

const approvedCategories = new Set([
  "smtp_authentication", "connection", "tls", "timeout", "provider_rejection", "message_rejection", "unknown",
]);
const approvedCodes = new Set([
  "EAUTH", "ECONNECTION", "ESOCKET", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH",
  "ENOTFOUND", "EDNS", "EAI_AGAIN", "EPIPE", "ETIMEDOUT", "ESOCKETTIMEDOUT", "ETLS",
  "ERR_TLS_CERT_ALTNAME_INVALID", "DEPTH_ZERO_SELF_SIGNED_CERT", "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID", "CERT_REVOKED", "CERT_SIGNATURE_FAILURE", "CERT_UNTRUSTED",
  "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_GET_ISSUER_CERT", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "ERR_SSL_WRONG_VERSION_NUMBER", "ERR_SSL_PROTOCOL_ERROR",
  "EENVELOPE", "EMESSAGE",
]);

function smtpError({ code, originalCode, responseCode, causeCode } = {}) {
  const error = new Error("Private SMTP response includes fake-token-value, sender@example.invalid, and credential-value");
  if (code) error.code = code;
  if (originalCode) error.originalCode = originalCode;
  if (responseCode) error.responseCode = responseCode;
  if (causeCode) error.cause = { code: causeCode, message: "sensitive nested detail" };
  error.response = "provider text with address@example.invalid and token-value";
  error.command = "AUTH PLAIN with private-payload";
  return error;
}

describe("sanitized SMTP error diagnostics", () => {
  const cases = [
    ["authentication", { code: "EAUTH", responseCode: 535 }, "smtp_authentication", "EAUTH"],
    ["connection", { code: "ECONNECTION" }, "connection", "ECONNECTION"],
    ["direct certificate-chain failure", { code: "UNABLE_TO_GET_ISSUER_CERT_LOCALLY" }, "tls", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY"],
    ["Nodemailer-wrapped certificate-chain failure", { code: "ETLS", originalCode: "UNABLE_TO_VERIFY_LEAF_SIGNATURE" }, "tls", "UNABLE_TO_VERIFY_LEAF_SIGNATURE"],
    ["nested certificate-chain failure", { code: "ESOCKET", causeCode: "SELF_SIGNED_CERT_IN_CHAIN" }, "tls", "SELF_SIGNED_CERT_IN_CHAIN"],
    ["expired certificate", { code: "CERT_HAS_EXPIRED" }, "tls", "CERT_HAS_EXPIRED"],
    ["self-signed certificate", { code: "DEPTH_ZERO_SELF_SIGNED_CERT" }, "tls", "DEPTH_ZERO_SELF_SIGNED_CERT"],
    ["certificate hostname mismatch", { code: "ERR_TLS_CERT_ALTNAME_INVALID" }, "tls", "ERR_TLS_CERT_ALTNAME_INVALID"],
    ["timeout", { code: "ETIMEDOUT" }, "timeout", "ETIMEDOUT"],
    ["temporary provider rejection", { responseCode: 451 }, "provider_rejection", undefined],
    ["permanent provider rejection", { responseCode: 550 }, "provider_rejection", undefined],
  ];

  for (const [label, fields, category, code] of cases) {
    it(`classifies ${label} without retaining raw error details`, () => {
      const error = smtpError(fields);
      const details = getSafeEmailErrorDetails(error);
      assert.equal(details.category, category);
      assert.equal(details.code, code);
      assert.ok(approvedCategories.has(details.category));
      if (details.code) assert.ok(approvedCodes.has(details.code));
      assert.ok(Object.keys(details).every(key => ["category", "code", "smtpResponseCode"].includes(key)));
      if (fields.responseCode) assert.equal(details.smtpResponseCode, fields.responseCode);
      const previousError = console.error;
      let logArguments;
      console.error = (...args) => { logArguments = args; };
      try {
        logEmailFailure("SMTP diagnostic test", error);
      } finally {
        console.error = previousError;
      }
      assert.equal(logArguments[0], "SMTP diagnostic test email could not be sent.");
      assert.deepEqual(logArguments[1], details);
      const serialized = JSON.stringify(logArguments);
      assert.doesNotMatch(serialized, /fake-token-value|sender@example\.invalid|credential-value|sensitive nested detail|AUTH PLAIN|token-value/i);
    });
  }

  it("keeps unknown TLS-like codes unknown and omits them from logs", () => {
    const error = smtpError({ code: "ERR_TLS_PRIVATE_TOKEN_SHOULD_NOT_LOG" });
    const details = getSafeEmailErrorDetails(error);
    assert.deepEqual(details, { category: "unknown" });
    const previousError = console.error;
    let logArguments;
    console.error = (...args) => { logArguments = args; };
    try {
      logEmailFailure("SMTP diagnostic test", error);
    } finally {
      console.error = previousError;
    }
    assert.deepEqual(logArguments, ["SMTP diagnostic test email could not be sent.", { category: "unknown" }]);
    assert.doesNotMatch(JSON.stringify(logArguments), /PRIVATE_TOKEN|fake-token-value|sender@example\.invalid|credential-value|token-value/i);
  });
});
