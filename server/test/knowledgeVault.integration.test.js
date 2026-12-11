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
process.env.JWT_SECRET = "isolated-knowledge-vault-integration-test-secret";

const { MongoMemoryServer } = require("mongodb-memory-server");
const User = require("../models/userModel");
const Knowledge = require("../models/knowledge");
const requireAuth = require("../middleware/requireAuth");
const { COOKIE_NAME } = require("../utils/authCookie");
const knowledgeRoutes = require("../routes/knowledgeRoutes");

const dbName = `knohired_knowledge_vault_${Date.now()}`;
const app = express();
let mongod;
let server;
let baseUrl;
let userOne;
let userTwo;
let recordOne;
let recordTwo;
let testRun = 0;

app.use(express.json({ limit: "100kb" }));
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

async function request(pathname, { method = "GET", body, user = userOne } = {}) {
  const headers = { Cookie: sessionCookie(user) };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function knowledgeBody(overrides = {}) {
  return {
    title: "React Hooks",
    category: "Frontend",
    difficulty: "Beginner",
    notes: "Notes about hooks and state management.",
    tags: ["React", "Hooks"],
    ...overrides,
  };
}

async function createRecord(user, overrides = {}) {
  return Knowledge.create({ ...knowledgeBody(overrides), user: user._id });
}

async function readList(query = "", user = userOne) {
  const response = await request(`/api/knowledge${query ? `?${query}` : ""}`, { user });
  assert.equal(response.status, 200);
  return response.json();
}

describe("Knowledge Vault API with MongoMemoryServer", { concurrency: false }, () => {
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
    await Knowledge.init();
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
      { name: "Vault Test One", email: `vault-one-${suffix}@example.invalid`, passwordHash: "test-hash-one", emailVerified: true, verificationStatus: "verified" },
      { name: "Vault Test Two", email: `vault-two-${suffix}@example.invalid`, passwordHash: "test-hash-two", emailVerified: true, verificationStatus: "verified" },
    ]);
    [recordOne, recordTwo] = await Promise.all([
      createRecord(userOne, { title: "User One knowledge" }),
      createRecord(userTwo, { title: "User Two knowledge" }),
    ]);
  });

  afterEach(async () => {
    await Knowledge.deleteMany({});
    await User.deleteMany({});
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it("creates owner-scoped records with favorites defaulting to false", async () => {
    const response = await request("/api/knowledge", {
      method: "POST",
      body: knowledgeBody({ title: "New record", user: userTwo._id.toString() }),
    });
    assert.equal(response.status, 201);
    const { data } = await response.json();
    assert.equal(data.user, userOne._id.toString());
    assert.equal(data.isFavorite, false);
    assert.equal((await Knowledge.findById(data._id)).user.toString(), userOne._id.toString());
    const defaultPage = await readList();
    assert.equal(defaultPage.limit, 20);
    assert.equal(defaultPage.count, defaultPage.totalCount);
  });

  it("treats older documents without a favorite field as not favorited", async () => {
    const legacyId = new mongoose.Types.ObjectId();
    await Knowledge.collection.insertOne({
      _id: legacyId,
      user: userOne._id,
      title: "Older record without favorite metadata",
      category: "Legacy custom category",
      difficulty: "Beginner",
      notes: "Existing content remains available.",
      tags: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    assert.equal((await Knowledge.findById(legacyId)).isFavorite, false);
    const notFavorited = await readList("favorite=false");
    assert.ok(notFavorited.data.some(item => item._id === legacyId.toString()));
  });

  it("searches title and notes using literal, case-insensitive substring matching per owner", async () => {
    await createRecord(userOne, { title: "React.* literal", notes: "A useful state pattern" });
    await createRecord(userOne, { title: "Unrelated title", notes: "Use REACT.* literally here" });
    await createRecord(userOne, { title: "ReactX literal", notes: "Should not match a regex wildcard" });
    await createRecord(userTwo, { title: "React.* private", notes: "private" });

    const titleSearch = await readList("q=REACT.*");
    assert.equal(titleSearch.totalCount, 2);
    assert.deepEqual(titleSearch.data.map(item => item.title).sort(), ["React.* literal", "Unrelated title"]);

    const notesSearch = await readList("q=useful%20state");
    assert.equal(notesSearch.totalCount, 1);
    assert.equal(notesSearch.data[0].title, "React.* literal");
    assert.ok(titleSearch.data.every(item => item.user === userOne._id.toString()));
  });

  it("filters by existing categories, difficulty, and favorites together", async () => {
    await createRecord(userOne, { title: "Advanced favorite", category: "System Design", difficulty: "Advanced", isFavorite: true });
    await createRecord(userOne, { title: "Advanced nonfavorite", category: "System Design", difficulty: "Advanced" });
    await createRecord(userOne, { title: "Other category", category: "Custom legacy category", difficulty: "Advanced", isFavorite: true });

    const matches = await readList("category=System%20Design&difficulty=Advanced&favorite=true");
    assert.equal(matches.totalCount, 1);
    assert.deepEqual(matches.data.map(item => item.title), ["Advanced favorite"]);
    const customCategory = await readList("category=Custom%20legacy%20category");
    assert.equal(customCategory.totalCount, 1);
  });

  it("matches category substrings case-insensitively with whitespace tolerance and combines all filters", async () => {
    const legacyId = new mongoose.Types.ObjectId();
    await Knowledge.collection.insertOne({
      _id: legacyId,
      user: userOne._id,
      title: "Whitespace frontend record",
      category: "  FrOnTeNd  ",
      difficulty: "Beginner",
      notes: "A React event marker for the integration test.",
      tags: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await createRecord(userOne, {
      title: "Different difficulty record",
      category: "Frontend",
      difficulty: "Advanced",
      notes: "A React event marker for the integration test.",
    });
    await createRecord(userTwo, {
      title: "Another user's matching record",
      category: "Frontend",
      difficulty: "Beginner",
      notes: "A React event marker for the integration test.",
    });

    const combined = await readList("q=React%20event&category=%20fr%20&difficulty=Beginner");
    assert.equal(combined.totalCount, 1);
    assert.equal(combined.data[0]._id, legacyId.toString());
    assert.equal(combined.data[0].category, "  FrOnTeNd  ");

    const categoryOnly = await readList("category=front&difficulty=Beginner");
    assert.equal(categoryOnly.totalCount, 2);
    assert.ok(categoryOnly.data.some(item => item._id === legacyId.toString()));

    const completeName = await readList("category=%20frontend%20&difficulty=Beginner");
    assert.equal(completeName.totalCount, 2);
  });

  it("accepts a custom category through the API and filters it as an escaped literal", async () => {
    const created = await request("/api/knowledge", {
      method: "POST",
      body: knowledgeBody({ title: "Custom category record", category: "C++ / Systems" }),
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.data.category, "C++ / Systems");

    const matches = await readList("category=C%2B%2B%20%2F%20Systems");
    assert.equal(matches.totalCount, 1);
    assert.equal(matches.data[0]._id, createdBody.data._id);

    const partialCustomMatch = await readList("category=systems");
    assert.equal(partialCustomMatch.totalCount, 1);
    assert.equal(partialCustomMatch.data[0]._id, createdBody.data._id);

    await createRecord(userOne, { title: "System Design record", category: "System Design" });
    const partialCategory = await readList("category=system");
    assert.equal(partialCategory.totalCount, 2);
  });

  it("supports newest, oldest, alphabetical, bounded pages, and page clamping", async () => {
    await Knowledge.deleteOne({ _id: recordOne._id, user: userOne._id });
    const alpha = await createRecord(userOne, { title: "Alpha", category: "Pagination" });
    const middle = await createRecord(userOne, { title: "Middle", category: "Pagination" });
    const omega = await createRecord(userOne, { title: "Omega", category: "Pagination" });
    await createRecord(userOne, { title: "Filtered", category: "System Design" });
    await Knowledge.collection.updateOne({ _id: alpha._id }, { $set: { createdAt: new Date("2024-01-01T00:00:00Z") } });
    await Knowledge.collection.updateOne({ _id: middle._id }, { $set: { createdAt: new Date("2024-02-01T00:00:00Z") } });
    await Knowledge.collection.updateOne({ _id: omega._id }, { $set: { createdAt: new Date("2024-03-01T00:00:00Z") } });

    const oldest = await readList("sort=oldest&limit=2");
    assert.deepEqual(oldest.data.map(item => item.title), ["Alpha", "Middle"]);
    const newest = await readList("category=Pagination&sort=newest&limit=1&page=1");
    assert.equal(newest.data[0].title, "Omega");
    const alphabetical = await readList("sort=alphabetical&limit=1000");
    assert.deepEqual(alphabetical.data.map(item => item.title), ["Alpha", "Filtered", "Middle", "Omega"]);
    assert.equal(alphabetical.limit, 100);
    assert.equal(alphabetical.page, 1);

    const finalPage = await readList("category=Pagination&sort=oldest&limit=1&page=3");
    assert.equal(finalPage.page, 3);
    assert.equal(finalPage.data[0].title, "Omega");
    const deletion = await request(`/api/knowledge/${finalPage.data[0]._id}`, { method: "DELETE" });
    assert.equal(deletion.status, 200);
    const afterLastDelete = await readList("category=Pagination&sort=oldest&limit=1&page=3");
    assert.equal(afterLastDelete.page, 2);
    assert.equal(afterLastDelete.totalPages, 2);

    const afterFilter = await readList("category=System%20Design&sort=oldest&limit=1&page=8");
    assert.equal(afterFilter.page, 1);
    assert.equal(afterFilter.totalPages, 1);
  });

  it("sets favorites idempotently and prevents cross-user favorite access", async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await request(`/api/knowledge/${recordOne._id}/favorite`, {
        method: "PATCH",
        body: { isFavorite: true },
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).data.isFavorite, true);
    }
    assert.equal((await Knowledge.findById(recordOne._id)).isFavorite, true);

    const crossUser = await request(`/api/knowledge/${recordTwo._id}/favorite`, {
      method: "PATCH",
      body: { isFavorite: true },
    });
    assert.equal(crossUser.status, 404);
    assert.equal((await Knowledge.findById(recordTwo._id)).isFavorite, false);
    const favoriteList = await readList("favorite=true");
    assert.deepEqual(favoriteList.data.map(item => item._id), [recordOne._id.toString()]);

    assert.equal((await request("/api/knowledge/not-an-id/favorite", { method: "PATCH", body: { isFavorite: true } })).status, 400);
    assert.equal((await request(`/api/knowledge/${recordOne._id}/favorite`, { method: "PATCH", body: { isFavorite: "true" } })).status, 400);
  });

  it("keeps read, update, and delete operations scoped to the record owner", async () => {
    const otherList = await readList("", userTwo);
    assert.deepEqual(otherList.data.map(item => item._id), [recordTwo._id.toString()]);

    const update = await request(`/api/knowledge/${recordTwo._id}`, {
      method: "PUT",
      user: userOne,
      body: knowledgeBody({ title: "Unauthorized update" }),
    });
    assert.equal(update.status, 404);
    const deletion = await request(`/api/knowledge/${recordTwo._id}`, { method: "DELETE", user: userOne });
    assert.equal(deletion.status, 404);
    assert.equal((await Knowledge.findById(recordTwo._id)).title, "User Two knowledge");
  });

  it("rejects invalid query and form values without exposing database errors", async () => {
    for (const query of [
      "page=0",
      "page=not-a-number",
      "limit=-1",
      "difficulty=Expert",
      "sort=unknown",
      `q=${"x".repeat(101)}`,
    ]) {
      const response = await request(`/api/knowledge?${query}`);
      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(body.success, false);
      assert.doesNotMatch(JSON.stringify(body), /CastError|MongoServerError|stack/i);
    }

    const invalidCreate = await request("/api/knowledge", {
      method: "POST",
      body: knowledgeBody({ title: "", difficulty: "Expert" }),
    });
    assert.equal(invalidCreate.status, 400);
    const invalidUpdate = await request(`/api/knowledge/${recordOne._id}`, {
      method: "PUT",
      body: knowledgeBody({ tags: 42 }),
    });
    assert.equal(invalidUpdate.status, 400);
    assert.equal(await Knowledge.countDocuments({ user: userOne._id }), 1);
  });

  it("declares only the owner-prefixed indexes used for Vault listing and sorting", () => {
    const indexes = Knowledge.schema.indexes().map(([keys]) => keys);
    assert.ok(indexes.some(keys => keys.user === 1 && keys.createdAt === -1 && keys._id === -1));
    assert.ok(indexes.some(keys => keys.user === 1 && keys.title === 1 && keys._id === 1));
    assert.equal(indexes.some(keys => Object.keys(keys).length === 1 && keys.user === 1), false);
  });
});
