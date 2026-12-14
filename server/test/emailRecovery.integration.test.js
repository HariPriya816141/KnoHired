const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const { after, afterEach, before, describe, it } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

process.env.NODE_ENV = "test";
process.env.EMAIL_MODE = "test";
process.env.MONGOMS_DOWNLOAD_DIR = path.join(os.tmpdir(), "knohired-mongodb-binaries");
process.env.MONGOMS_VERSION = "7.0.14";
process.env.JWT_SECRET = "isolated-email-recovery-integration-test-secret";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.APP_URL = "http://localhost:5173";

const { MongoMemoryServer } = require("mongodb-memory-server");
const User = require("../models/userModel");
const Knowledge = require("../models/knowledge");
const CoachHistory = require("../models/coachHistoryModel");
const ArenaHistory = require("../models/arenaHistoryModel");
const authRoutes = require("../routes/authRoutes");
const requireAuth = require("../middleware/requireAuth");
const knowledgeRoutes = require("../routes/knowledgeRoutes");
const aiRoutes = require("../routes/aiRoutes");
const arenaRoutes = require("../routes/arenaRoutes");
const { COOKIE_NAME } = require("../utils/authCookie");
const { hashToken } = require("../utils/secureToken");
const emailService = require("../services/emailService");
const { signup, resendVerification } = require("../controllers/authController");
const { forgotPassword } = require("../controllers/passwordRecoveryController");
const { countLegacyAccounts } = require("../scripts/dryRunLegacyVerificationMigration");

const dbName = `knohired_email_recovery_${Date.now()}`;
const app = express();
const allowedOrigin = process.env.CLIENT_URL;
let mongod;
let server;
let baseUrl;
let testRun = 0;

app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use("/api", (req, res, next) => {
  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(req.method);
  if (isMutation && req.get("origin") !== allowedOrigin) return res.status(403).json({ success: false, message: "Request origin is not allowed." });
  next();
});
app.use("/api/auth", authRoutes);
app.use("/api/knowledge", requireAuth, knowledgeRoutes);
app.use("/api", requireAuth, aiRoutes);
app.use("/api", requireAuth, arenaRoutes);

function request(pathname, method = "GET", body, cookie) {
  const headers = {};
  if (method !== "GET") headers.Origin = allowedOrigin;
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return fetch(`${baseUrl}${pathname}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

function extractCookie(response) {
  const header = response.headers.getSetCookie().find(value => value.startsWith(`${COOKIE_NAME}=`));
  return header ? header.split(";")[0] : "";
}

function sessionCookie(user) {
  const token = jwt.sign(
    { sub: user._id.toString(), ver: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: "5m" }
  );
  return `${COOKIE_NAME}=${token}`;
}

function extractToken(message) {
  const match = message?.text?.match(/#token=([A-Za-z0-9_-]+)/);
  assert.ok(match, "captured test email should contain a local action link");
  return decodeURIComponent(match[1]);
}

async function register(email, password = "StrongPass123") {
  const response = await request("/api/auth/signup", "POST", { name: "Integration Test User", email, password });
  return { response, body: await response.json() };
}

async function createUser({ email, password = "StrongPass123", verificationStatus = "verified", emailVerified = true }) {
  const user = await User.create({
    name: "Integration Test User",
    email,
    passwordHash: await bcrypt.hash(password, 4),
    verificationStatus,
    emailVerified,
  });
  return user;
}

async function assertGenericError(response, expectedStatus = 400) {
  assert.equal(response.status, expectedStatus);
  const body = await response.json();
  assert.equal(body.success, false);
  assert.equal(typeof body.message, "string");
  assert.doesNotMatch(JSON.stringify(body), /CastError|MongoServerError|stack|tokenHash|passwordResetTokenHash/i);
  return body;
}

function controllerResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

async function captureEmailFailure(operation) {
  const logged = [];
  const previousError = console.error;
  const previousConfig = Object.fromEntries(["EMAIL_MODE", "BREVO_API_KEY", "EMAIL_FROM"].map(key => [key, process.env[key]]));
  process.env.EMAIL_MODE = "api";
  process.env.BREVO_API_KEY = "synthetic-integration-api-key";
  process.env.EMAIL_FROM = "KnoHired <sender@example.invalid>";
  emailService.setTestFetchOverride(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ messageId: "<201798300811.5787683@relay.domain.com>" }),
  }));
  console.error = (...args) => logged.push(args.map(value => typeof value === "string" ? value : JSON.stringify(value)).join(" "));
  try {
    const result = await operation();
    return { result, logged: logged.join("\n") };
  } finally {
    console.error = previousError;
    emailService.clearTestFetchOverride();
    for (const [key, value] of Object.entries(previousConfig)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe("email verification and password recovery with MongoMemoryServer", { concurrency: false }, () => {
  before(async () => {
    const projectRoot = path.resolve(__dirname, "..");
    const binaryDir = path.resolve(process.env.MONGOMS_DOWNLOAD_DIR);
    const relativeBinaryDir = path.relative(projectRoot, binaryDir);
    assert.ok(relativeBinaryDir.startsWith("..") || path.isAbsolute(relativeBinaryDir), "MongoDB binary cache must remain outside the project");

    mongod = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION, downloadDir: binaryDir },
      instance: { dbName, ip: "127.0.0.1" },
    });
    const mongoUri = mongod.getUri(dbName);
    const parsedUri = new URL(mongoUri);
    assert.ok(["127.0.0.1", "localhost"].includes(parsedUri.hostname), "tests must connect only to loopback MongoDB");
    assert.equal(parsedUri.pathname.replace(/^\//, ""), dbName, "tests must use an isolated database");
    assert.equal(parsedUri.username, "");
    assert.equal(parsedUri.password, "");

    await mongoose.connect(mongoUri);
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterEach(async () => {
    await Knowledge.deleteMany({});
    await CoachHistory.deleteMany({});
    await ArenaHistory.deleteMany({});
    await User.deleteMany({});
    emailService.clearCapturedMessages();
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it("creates pending accounts with hashed verification tokens and blocks workspace access", async () => {
    const email = `pending-${Date.now()}@example.invalid`;
    const { response, body } = await register(email);
    const messages = emailService.getCapturedMessages();
    const token = extractToken(messages[0]);
    assert.equal(response.status, 201);
    assert.equal(body.user.emailVerified, false);
    assert.equal(body.user.verificationStatus, "pending");
    assert.equal(body.emailRequestAccepted, true);
    assert.equal(extractCookie(response), "");

    const stored = await User.findOne({ email }).select("+emailVerificationTokenHash +emailVerificationExpiresAt");
    assert.equal(stored.emailVerificationTokenHash, hashToken(token));
    assert.notEqual(stored.emailVerificationTokenHash, token);
    assert.ok(stored.emailVerificationExpiresAt > new Date());

    const login = await request("/api/auth/login", "POST", { email, password: "StrongPass123" });
    assert.equal(login.status, 403);
    assert.equal((await login.json()).code, "EMAIL_VERIFICATION_REQUIRED");
    const session = jwt.sign({ sub: stored._id.toString(), ver: stored.tokenVersion }, process.env.JWT_SECRET);
    const cookie = `${COOKIE_NAME}=${session}`;
    const protectedRequests = await Promise.all([
      request("/api/knowledge", "GET", undefined, cookie),
      request("/api/knowledge/stats", "GET", undefined, cookie),
      request("/api/history", "GET", undefined, cookie),
      request("/api/coach/stats", "GET", undefined, cookie),
      request("/api/arena/history", "GET", undefined, cookie),
      request("/api/arena/stats", "GET", undefined, cookie),
      request("/api/coach", "POST", {}, cookie),
      request("/api/arena", "POST", {}, cookie),
    ]);
    for (const endpointResponse of protectedRequests) {
      assert.equal(endpointResponse.status, 403);
      assert.equal((await endpointResponse.json()).code, "EMAIL_VERIFICATION_REQUIRED");
    }
  });

  it("verifies valid tokens once and rejects reuse", async () => {
    const email = `verify-${Date.now()}@example.invalid`;
    await register(email);
    const unrelated = await User.create({
      name: "Unrelated Pending User",
      email: `unrelated-${Date.now()}@example.invalid`,
      passwordHash: await bcrypt.hash("UnrelatedPass123", 4),
      verificationStatus: "pending",
      emailVerified: false,
    });
    const token = extractToken(emailService.getCapturedMessages()[0]);
    const verificationAttempts = await Promise.all([
      request("/api/auth/verify-email", "POST", { token }),
      request("/api/auth/verify-email", "POST", { token }),
    ]);
    assert.deepEqual(verificationAttempts.map(response => response.status).sort(), [200, 400]);
    const verified = verificationAttempts.find(response => response.status === 200);
    assert.equal((await verified.json()).user.emailVerified, true);
    const stored = await User.findOne({ email });
    assert.equal(stored.verificationStatus, "verified");
    assert.equal(stored.emailVerificationTokenHash, undefined);
    assert.equal((await User.findById(unrelated._id)).emailVerified, false);
    assert.equal((await User.findById(unrelated._id)).verificationStatus, "pending");
    assert.equal((await request("/api/auth/verify-email", "POST", { token })).status, 400);
    const login = await request("/api/auth/login", "POST", { email, password: "StrongPass123" });
    assert.equal(login.status, 200);
    assert.ok(extractCookie(login));
  });

  it("rejects expired and invalid verification tokens without exposing internals", async () => {
    const email = `expired-verify-${Date.now()}@example.invalid`;
    await register(email);
    const token = extractToken(emailService.getCapturedMessages()[0]);
    await User.updateOne({ email }, { $set: { emailVerificationExpiresAt: new Date(Date.now() - 1000) } });
    await assertGenericError(await request("/api/auth/verify-email", "POST", { token }));
    await assertGenericError(await request("/api/auth/verify-email", "POST", { token: "invalid-token-value" }));
  });

  it("resends with a cooldown and invalidates the earlier verification link", async () => {
    const email = `resend-${Date.now()}@example.invalid`;
    await register(email);
    const firstToken = extractToken(emailService.getCapturedMessages()[0]);
    await User.updateOne({ email }, { $set: { emailVerificationLastSentAt: new Date(Date.now() - 120_000) } });

    const firstResend = await request("/api/auth/resend-verification", "POST", { email });
    assert.equal(firstResend.status, 200);
    assert.equal(emailService.getCapturedMessages().length, 2);
    const secondResend = await request("/api/auth/resend-verification", "POST", { email });
    assert.equal(secondResend.status, 200);
    assert.equal(emailService.getCapturedMessages().length, 2);

    const secondToken = extractToken(emailService.getCapturedMessages()[1]);
    assert.notEqual(firstToken, secondToken);
    await assertGenericError(await request("/api/auth/verify-email", "POST", { token: firstToken }));
    assert.equal((await request("/api/auth/verify-email", "POST", { token: secondToken })).status, 200);
  });

  it("preserves legacy access without marking legacy emails verified and counts them read-only", async () => {
    const email = `legacy-${Date.now()}@example.invalid`;
    const id = new mongoose.Types.ObjectId();
    await User.collection.insertOne({
      _id: id,
      name: "Legacy Integration User",
      email,
      passwordHash: await bcrypt.hash("LegacyPass123", 4),
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const legacy = await User.findById(id);
    assert.equal(legacy.emailVerified, false);
    assert.equal(legacy.verificationStatus, "legacy");
    assert.equal(await countLegacyAccounts(), 1);
    const login = await request("/api/auth/login", "POST", { email, password: "LegacyPass123" });
    const cookie = extractCookie(login);
    assert.equal(login.status, 200);
    assert.equal((await request("/api/auth/me", "GET", undefined, cookie)).status, 200);
    assert.equal((await request("/api/knowledge", "GET", undefined, cookie)).status, 200);
    const responseUser = (await (await request("/api/auth/me", "GET", undefined, cookie)).json()).user;
    assert.equal(responseUser.emailVerified, false);
    assert.equal(responseUser.verificationStatus, "legacy");

    await request("/api/auth/resend-verification", "POST", { email });
    const token = extractToken(emailService.getCapturedMessages()[0]);
    assert.equal((await request("/api/auth/verify-email", "POST", { token })).status, 200);
    assert.equal((await User.findById(id)).verificationStatus, "verified");
    assert.equal(await countLegacyAccounts(), 0);
  });

  it("scopes Coach and Arena histories and statistics to the authenticated owner", async () => {
    const owner = await createUser({ email: `owner-${Date.now()}@example.invalid` });
    const other = await createUser({ email: `other-owner-${Date.now()}@example.invalid` });
    await CoachHistory.create([
      { user: owner._id, topic: "Owner topic", action: "Explain", response: "Owner response" },
      { user: other._id, topic: "Other topic", action: "Explain", response: "Other response" },
    ]);
    await ArenaHistory.create([
      { user: owner._id, category: "React", difficulty: "Easy", response: "Owner arena response" },
      { user: other._id, category: "MongoDB", difficulty: "Hard", response: "Other arena response" },
    ]);

    const cookie = sessionCookie(owner);
    const [coachHistoryResponse, coachStatsResponse, arenaHistoryResponse, arenaStatsResponse] = await Promise.all([
      request("/api/history", "GET", undefined, cookie),
      request("/api/coach/stats", "GET", undefined, cookie),
      request("/api/arena/history", "GET", undefined, cookie),
      request("/api/arena/stats", "GET", undefined, cookie),
    ]);
    const coachHistory = await coachHistoryResponse.json();
    const coachStats = await coachStatsResponse.json();
    const arenaHistory = await arenaHistoryResponse.json();
    const arenaStats = await arenaStatsResponse.json();

    assert.deepEqual(coachHistory.history.map(item => item.topic), ["Owner topic"]);
    assert.equal(coachStats.totalSessions, 1);
    assert.deepEqual(coachStats.recentSessions.map(item => item.topic), ["Owner topic"]);
    assert.deepEqual(arenaHistory.history.map(item => item.category), ["React"]);
    assert.equal(arenaStats.totalSessions, 1);
    assert.deepEqual(arenaStats.recentSessions.map(item => item.category), ["React"]);
  });

  it("returns the same forgot-password response for known and unknown emails", async () => {
    await createUser({ email: `recovery-${Date.now()}@example.invalid` });
    const email = (await User.findOne({ name: "Integration Test User" })).email;
    const known = await request("/api/auth/forgot-password", "POST", { email });
    const unknown = await request("/api/auth/forgot-password", "POST", { email: `unknown-${Date.now()}@example.invalid` });
    const knownBody = await known.json();
    const unknownBody = await unknown.json();
    assert.equal(known.status, 202);
    assert.equal(unknown.status, 202);
    assert.deepEqual(knownBody, unknownBody);
    assert.equal(emailService.getCapturedMessages().length, 1);
    const token = extractToken(emailService.getCapturedMessages()[0]);
    const stored = await User.findOne({ email }).select("+passwordResetTokenHash +passwordResetExpiresAt");
    assert.equal(stored.passwordResetTokenHash, hashToken(token));
    assert.notEqual(stored.passwordResetTokenHash, token);
    const repeated = await request("/api/auth/forgot-password", "POST", { email });
    assert.deepEqual(await repeated.json(), knownBody);
    assert.equal(emailService.getCapturedMessages().length, 1);
  });

  it("rejects expired and invalid password-reset tokens", async () => {
    const email = `expired-reset-${Date.now()}@example.invalid`;
    await createUser({ email });
    await request("/api/auth/forgot-password", "POST", { email });
    const token = extractToken(emailService.getCapturedMessages()[0]);
    await User.updateOne({ email }, { $set: { passwordResetExpiresAt: new Date(Date.now() - 1000) } });
    await assertGenericError(await request("/api/auth/reset-password", "POST", { token, password: "NewStrongPass123" }));
    await assertGenericError(await request("/api/auth/reset-password", "POST", { token: "invalid-reset-token", password: "NewStrongPass123" }));
  });

  it("resets with a one-use token, hashes the new password, and revokes existing sessions", async () => {
    const email = `reset-${Date.now()}@example.invalid`;
    const oldPassword = "OldStrongPass123";
    const newPassword = "NewStrongPass456";
    const user = await createUser({ email, password: oldPassword });
    const otherUser = await createUser({ email: `other-${Date.now()}@example.invalid`, password: "OtherStrongPass789" });
    const otherUserHash = (await User.findById(otherUser._id).select("+passwordHash")).passwordHash;
    const oldLogin = await request("/api/auth/login", "POST", { email, password: oldPassword });
    const oldCookie = extractCookie(oldLogin);
    assert.equal(oldLogin.status, 200);

    await request("/api/auth/forgot-password", "POST", { email });
    const token = extractToken(emailService.getCapturedMessages()[0]);
    const weakPassword = await request("/api/auth/reset-password", "POST", { token, password: "short" });
    assert.equal(weakPassword.status, 400);
    assert.match((await weakPassword.json()).message, /Password must be between/);
    const resetAttempts = await Promise.all([
      request("/api/auth/reset-password", "POST", { token, password: newPassword }),
      request("/api/auth/reset-password", "POST", { token, password: newPassword }),
    ]);
    assert.deepEqual(resetAttempts.map(response => response.status).sort(), [200, 400]);
    assert.equal((await User.findById(user._id)).tokenVersion, 1);
    await assertGenericError(await request("/api/auth/reset-password", "POST", { token, password: "AnotherStrongPass1" }));

    const resetUser = await User.findById(user._id).select("+passwordHash +passwordResetTokenHash");
    assert.notEqual(resetUser.passwordHash, newPassword);
    assert.equal(await bcrypt.compare(newPassword, resetUser.passwordHash), true);
    assert.equal(resetUser.passwordResetTokenHash, undefined);
    assert.equal((await User.findById(otherUser._id).select("+passwordHash")).passwordHash, otherUserHash);
    assert.equal((await request("/api/auth/me", "GET", undefined, oldCookie)).status, 401);
    assert.equal((await request("/api/auth/login", "POST", { email, password: oldPassword })).status, 401);
    const newLogin = await request("/api/auth/login", "POST", { email, password: newPassword });
    assert.equal(newLogin.status, 200);
    assert.equal((await request("/api/auth/me", "GET", undefined, extractCookie(newLogin))).status, 200);
  });

  it("rate limits password recovery with a response that does not identify an account", async () => {
    const response = await request("/api/auth/forgot-password", "POST", { email: `rate-limit-${Date.now()}@example.invalid` });
    assert.equal(response.status, 429);
    assert.deepEqual(await response.json(), {
      success: false,
      message: "If an account matches that email, we'll attempt to send a password reset link.",
    });
    assert.equal(emailService.getCapturedMessages().length, 0);
  });

  it("keeps failed registration email responses safe and allows recovery by resending", async () => {
    const email = `delivery-failure-${Date.now()}@example.invalid`;
    const { result, logged } = await captureEmailFailure(async () => {
      const response = controllerResponse();
      await signup({ body: { name: "Delivery Failure User", email: ` ${email.toUpperCase()} `, password: "StrongPass123" } }, response);
      return response;
    });

    assert.equal(result.statusCode, 201);
    assert.equal(result.body.emailRequestAccepted, false);
    assert.match(result.body.message, /email could not be sent/i);
    assert.doesNotMatch(JSON.stringify(result.body), /sensitive-token-sentinel|BREVO_API_KEY|raw provider detail|#token=/i);
    assert.match(logged, /provider_rejection/);
    assert.match(logged, /200/);
    assert.doesNotMatch(logged, /sensitive-token-sentinel|synthetic-integration-api-key|#token=/i);

    const stored = await User.findOne({ email }).select("+emailVerificationTokenHash +emailVerificationExpiresAt");
    assert.ok(stored);
    assert.equal(stored.email, email.toLowerCase());
    assert.ok(stored.emailVerificationTokenHash);
    assert.ok(stored.emailVerificationExpiresAt > new Date());
    assert.equal(emailService.getCapturedMessages().length, 0);

    await User.updateOne({ _id: stored._id }, { $set: { emailVerificationLastSentAt: new Date(Date.now() - 120_000) } });
    const resend = controllerResponse();
    await resendVerification({ body: { email } }, resend);
    assert.equal(resend.statusCode, 200);
    assert.equal(resend.body.success, true);
    assert.equal(emailService.getCapturedMessages().length, 1);
    const token = extractToken(emailService.getCapturedMessages()[0]);
    assert.equal(emailService.getCapturedMessages()[0].to, email.toLowerCase());

    const verification = await request("/api/auth/verify-email", "POST", { token });
    assert.equal(verification.status, 200);
    const verifiedUser = await User.findOne({ email });
    const restoredSession = await request("/api/auth/me", "GET", undefined, sessionCookie(verifiedUser));
    assert.equal(restoredSession.status, 200);
  });

  it("keeps password recovery delivery failures generic and suppresses raw provider details", async () => {
    const email = `recovery-delivery-failure-${Date.now()}@example.invalid`;
    await createUser({ email });
    const { result: known, logged } = await captureEmailFailure(async () => {
      const response = controllerResponse();
      await forgotPassword({ body: { email } }, response);
      return response;
    });
    const unknown = controllerResponse();
    await forgotPassword({ body: { email: `unknown-${email}` } }, unknown);

    assert.equal(known.statusCode, 202);
    assert.equal(unknown.statusCode, 202);
    assert.deepEqual(known.body, unknown.body);
    assert.doesNotMatch(JSON.stringify(known.body), /sensitive-token-sentinel|BREVO_API_KEY|raw provider detail|#token=/i);
    assert.match(logged, /provider_rejection/);
    assert.match(logged, /200/);
    assert.doesNotMatch(logged, /sensitive-token-sentinel|synthetic-integration-api-key|#token=/i);
    const stored = await User.findOne({ email }).select("+passwordResetTokenHash +passwordResetExpiresAt");
    assert.ok(stored.passwordResetTokenHash);
    assert.ok(stored.passwordResetExpiresAt > new Date());
    assert.equal(emailService.getCapturedMessages().length, 0);
  });
});
