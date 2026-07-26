const mongoose = require("mongoose");

const coachHistorySchema = new mongoose.Schema(
  {
    topic: {
      type: String,
      required: true,
    },
    action: {
      type: String,
      required: true,
    },
    response: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("CoachHistory", coachHistorySchema);