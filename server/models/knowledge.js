const mongoose = require("mongoose");

const knowledgeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      required: true,
    },

    difficulty: {
      type: String,
      enum: ["Beginner", "Intermediate", "Advanced"],
      required: true,
    },

    notes: {
      type: String,
      required: true,
    },

    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    isFavorite: { type: Boolean, default: false },
  },
  {
    timestamps: true,
  }
);

// These owner-prefixed indexes cover the Vault's two requested sort orders.
// The createdAt index also supports newest/oldest queries with additional
// owner-scoped filters, which are applied after the user's index range.
knowledgeSchema.index({ user: 1, createdAt: -1, _id: -1 });
knowledgeSchema.index({ user: 1, title: 1, _id: 1 });

module.exports = mongoose.model("Knowledge", knowledgeSchema);
