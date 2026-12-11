const dotenv = require("dotenv");
const mongoose = require("mongoose");
const User = require("../models/userModel");

async function countLegacyAccounts(UserModel = User) {
  return UserModel.countDocuments({
    emailVerified: { $ne: true },
    $or: [
      { verificationStatus: { $exists: false } },
      { verificationStatus: "legacy" },
    ],
  });
}

async function runDryRun() {
  dotenv.config();
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required to run this read-only preview.");
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const count = await countLegacyAccounts();
    console.log(`Legacy accounts that would be affected by a future mandatory-verification transition: ${count}`);
    console.log("Dry run only. No user records were changed.");
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  runDryRun().catch(error => {
    console.error("Legacy verification dry run failed:", error?.name || "unknown error");
    process.exitCode = 1;
  });
}

module.exports = { countLegacyAccounts, runDryRun };
