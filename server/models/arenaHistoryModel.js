const mongoose = require("mongoose");

const arenaHistorySchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
    },

    difficulty: {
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

module.exports = mongoose.model("ArenaHistory", arenaHistorySchema);