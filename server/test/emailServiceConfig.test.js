const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { validateEmailConfiguration } = require("../services/emailService");

const validProductionConfig = Object.freeze({
  NODE_ENV: "production",
  EMAIL_MODE: "api",
  BREVO_API_KEY: "synthetic-test-secret-value",
  EMAIL_FROM: "KnoHired <no-reply@example.invalid>",
  APP_URL: "https://knohired.example.invalid",
});

describe("production email configuration validation", () => {
  it("accepts a complete Brevo API configuration", () => {
    assert.equal(validateEmailConfiguration(validProductionConfig), true);
  });

  it("requires API mode to be explicit in production", () => {
    assert.throws(
      () => validateEmailConfiguration({ ...validProductionConfig, EMAIL_MODE: undefined }),
      /EMAIL_MODE=api/
    );
  });

  it("requires each production API variable by name", () => {
    for (const variable of ["BREVO_API_KEY", "EMAIL_FROM", "APP_URL"]) {
      const config = { ...validProductionConfig };
      delete config[variable];
      assert.throws(() => validateEmailConfiguration(config), new RegExp(variable));
    }
  });

  it("rejects invalid sender and application URL values without echoing them", () => {
    const invalidConfigs = [
      { ...validProductionConfig, EMAIL_FROM: "invalid\r\nBcc: attacker@example.invalid" },
      { ...validProductionConfig, EMAIL_FROM: "not-an-address" },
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

  it("requires an API key whenever API mode is selected", () => {
    assert.throws(() => validateEmailConfiguration({
      NODE_ENV: "development",
      EMAIL_MODE: "api",
      EMAIL_FROM: "no-reply@example.invalid",
    }), /BREVO_API_KEY/);
  });

  it("does not impose production API rules on automated tests or local console mode", () => {
    assert.equal(validateEmailConfiguration({ NODE_ENV: "test", EMAIL_MODE: "test" }), true);
    assert.equal(validateEmailConfiguration({ NODE_ENV: "development", EMAIL_MODE: "console" }), true);
  });

  it("does not allow test transport mode outside automated tests", () => {
    assert.throws(() => validateEmailConfiguration({ NODE_ENV: "production", EMAIL_MODE: "test" }), /EMAIL_MODE=api/);
    assert.throws(() => validateEmailConfiguration({ NODE_ENV: "development", EMAIL_MODE: "test" }), /only available/);
  });
});
