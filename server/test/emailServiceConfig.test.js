const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { validateEmailConfiguration } = require("../services/emailService");

const validProductionConfig = Object.freeze({
  NODE_ENV: "production",
  EMAIL_MODE: "smtp",
  SMTP_HOST: "smtp-relay.example.invalid",
  SMTP_PORT: "587",
  SMTP_SECURE: "false",
  SMTP_USER: "smtp-login@example.invalid",
  SMTP_PASS: "synthetic-test-secret-value",
  EMAIL_FROM: "KnoHired <no-reply@example.invalid>",
  APP_URL: "https://knohired.example.invalid",
});

describe("production email configuration validation", () => {
  it("accepts a complete STARTTLS configuration", () => {
    assert.equal(validateEmailConfiguration(validProductionConfig), true);
  });

  it("requires SMTP mode to be explicit in production", () => {
    assert.throws(
      () => validateEmailConfiguration({ ...validProductionConfig, EMAIL_MODE: undefined }),
      /EMAIL_MODE=smtp/
    );
  });

  it("rejects every missing required variable by name", () => {
    for (const variable of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM", "APP_URL"]) {
      const config = { ...validProductionConfig };
      delete config[variable];
      assert.throws(() => validateEmailConfiguration(config), new RegExp(variable));
    }
  });

  it("rejects invalid ports, TLS combinations, hosts, and sender values without echoing them", () => {
    const invalidConfigs = [
      { ...validProductionConfig, SMTP_PORT: "587abc" },
      { ...validProductionConfig, SMTP_PORT: "70000" },
      { ...validProductionConfig, SMTP_PORT: "465", SMTP_SECURE: "false" },
      { ...validProductionConfig, SMTP_PORT: "587", SMTP_SECURE: "true" },
      { ...validProductionConfig, SMTP_HOST: "smtp://invalid.example" },
      { ...validProductionConfig, EMAIL_FROM: "invalid\r\nBcc: attacker@example.invalid" },
      { ...validProductionConfig, APP_URL: "http://knohired.example.invalid" },
      { ...validProductionConfig, APP_URL: "https://user:password@knohired.example.invalid" },
    ];
    for (const config of invalidConfigs) {
      assert.throws(() => validateEmailConfiguration(config), error => {
        assert.equal(typeof error.message, "string");
        assert.doesNotMatch(error.message, /synthetic-test-secret-value|invalid\.example|attacker/i);
        return true;
      });
    }
  });

  it("does not impose production SMTP rules on automated tests or local development", () => {
    assert.equal(validateEmailConfiguration({ NODE_ENV: "test", EMAIL_MODE: "test" }), true);
    assert.equal(validateEmailConfiguration({ NODE_ENV: "development", EMAIL_MODE: "console" }), true);
  });
});
