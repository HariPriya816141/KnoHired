const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const { after, afterEach, before, beforeEach, describe, it } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

process.env.MONGOMS_DOWNLOAD_DIR = path.join(os.tmpdir(), "knohired-mongodb-binaries");
process.env.MONGOMS_VERSION = "7.0.14";
process.env.JWT_SECRET = "isolated-objectid-integration-test-secret";

const { MongoMemoryServer } = require("mongodb-memory-server");
const User = require("../models/userModel");
const Knowledge = require("../models/knowledge");
const requireAuth = require("../middleware/requireAuth");
const { COOKIE_NAME } = require("../utils/authCookie");
const knowledgeRoutes = require("../routes/knowledgeRoutes");

const dbName = `knohired_objectid_test_${Date.now()}`;
const app = express();
let mongod;
let server;
let baseUrl;
let userOne;
let userTwo;
let noteOne;
let noteTwo;
let testRun = 0;

app.use(express.json());
app.use(cookieParser());
app.use("/api/knowledge", requireAuth, knowledgeRoutes);

function sessionCookie(user) {
  const token = jwt.sign(
    { sub: user._id.toString(), ver: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: "5m" }
  );
  return `${COOKIE_NAME}=${token}`;
}

async function callKnowledge(id, method, user, body) {
  const headers = { Cookie: sessionCookie(user) };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return fetch(`${baseUrl}/api/knowledge/${id}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function assertSafeError(response, status, message) {
  assert.equal(response.status, status);
  const body = await response.json();
  assert.deepEqual(body, { success: false, message });
  assert.doesNotMatch(JSON.stringify(body), /CastError|MongoServerError|stack|mongoose/i);
}

function knowledgeBody(title) {
  return {
    title,
    category: "Integration Test",
    difficulty: "Beginner",
    notes: "Temporary test data",
    tags: ["objectid-test"],
  };
}

describe("Knowledge ObjectId handling against MongoMemoryServer", { concurrency: false }, () => {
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
    assert.ok(["127.0.0.1", "localhost"].includes(parsedUri.hostname), "MongoDB must bind to loopback");
    assert.equal(parsedUri.pathname.replace(/^\//, ""), dbName, "MongoDB must use the isolated test database");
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

  beforeEach(async () => {
    testRun += 1;
    const suffix = `${Date.now()}-${testRun}`;
    [userOne, userTwo] = await User.create([
      { name: "ObjectId Test One", email: `objectid-one-${suffix}@example.invalid`, passwordHash: "test-hash-one" },
      { name: "ObjectId Test Two", email: `objectid-two-${suffix}@example.invalid`, passwordHash: "test-hash-two" },
    ]);
    [noteOne, noteTwo] = await Knowledge.create([
      { ...knowledgeBody("Test note one"), user: userOne._id },
      { ...knowledgeBody("Test note two"), user: userTwo._id },
    ]);
  });

  afterEach(async () => {
    const userIds = [userOne?._id, userTwo?._id].filter(Boolean);
    if (userIds.length) {
      await Knowledge.deleteMany({ user: { $in: userIds } });
      await User.deleteMany({ _id: { $in: userIds } });
    }
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it("returns 400 for malformed IDs before querying on update", async () => {
    const original = Knowledge.findOneAndUpdate;
    Knowledge.findOneAndUpdate = () => { throw new Error("database query must not run for malformed IDs"); };
    try {
      await assertSafeError(
        await callKnowledge("not-a-mongo-id", "PUT", userOne, knowledgeBody("Bad update")),
        400,
        "Invalid knowledge ID."
      );
    } finally {
      Knowledge.findOneAndUpdate = original;
    }
  });

  it("returns 400 for malformed IDs before querying on delete", async () => {
    const original = Knowledge.findOneAndDelete;
    Knowledge.findOneAndDelete = () => { throw new Error("database query must not run for malformed IDs"); };
    try {
      await assertSafeError(
        await callKnowledge("not-a-mongo-id", "DELETE", userOne),
        400,
        "Invalid knowledge ID."
      );
    } finally {
      Knowledge.findOneAndDelete = original;
    }
  });

  it("returns 404 for valid IDs with no matching owned record", async () => {
    const missingId = new mongoose.Types.ObjectId().toString();
    await assertSafeError(
      await callKnowledge(missingId, "PUT", userOne, knowledgeBody("Missing update")),
      404,
      "Knowledge not found."
    );
    await assertSafeError(
      await callKnowledge(missingId, "DELETE", userOne),
      404,
      "Knowledge not found."
    );
  });

  it("returns 404 when either user updates or deletes the other user's record", async () => {
    for (const [id, user] of [[noteOne._id, userTwo], [noteTwo._id, userOne]]) {
      await assertSafeError(
        await callKnowledge(id, "PUT", user, knowledgeBody("Unauthorized update")),
        404,
        "Knowledge not found."
      );
      await assertSafeError(
        await callKnowledge(id, "DELETE", user),
        404,
        "Knowledge not found."
      );
    }
    assert.equal((await Knowledge.findById(noteOne._id)).title, "Test note one");
    assert.equal((await Knowledge.findById(noteTwo._id)).title, "Test note two");
  });

  it("allows the authenticated owner to update and delete their record", async () => {
    const update = await callKnowledge(noteOne._id, "PUT", userOne, knowledgeBody("Owner update"));
    assert.equal(update.status, 200);
    assert.equal((await Knowledge.findOne({ _id: noteOne._id, user: userOne._id })).title, "Owner update");

    const deletion = await callKnowledge(noteOne._id, "DELETE", userOne);
    assert.equal(deletion.status, 200);
    assert.equal(await Knowledge.findOne({ _id: noteOne._id, user: userOne._id }), null);
  });
});
