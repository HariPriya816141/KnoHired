const Knowledge = require("../models/knowledge");
const mongoose = require("mongoose");

const MAX_SEARCH_LENGTH = 100;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;
const VALID_DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];
const SORT_OPTIONS = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  alphabetical: { title: 1, _id: 1 },
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function positiveInteger(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function validateKnowledgePayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Enter valid knowledge details." };

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const difficulty = body.difficulty;
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";

  if (!title || title.length > 120) return { error: "Title is required and must be 120 characters or fewer." };
  if (!category || category.length > 100) return { error: "Category is required and must be 100 characters or fewer." };
  if (!VALID_DIFFICULTIES.includes(difficulty)) return { error: "Choose a valid difficulty." };
  if (!notes || notes.length > 20000) return { error: "Notes are required and must be 20,000 characters or fewer." };

  const submittedTags = Array.isArray(body.tags)
    ? body.tags
    : typeof body.tags === "string"
      ? body.tags.split(",")
      : [];
  if (body.tags !== undefined && body.tags !== null && !Array.isArray(body.tags) && typeof body.tags !== "string") {
    return { error: "Tags must be provided as a list or comma-separated text." };
  }
  if (submittedTags.length > 20 || submittedTags.some(tag => typeof tag !== "string")) {
    return { error: "Use no more than 20 valid tags." };
  }
  const tags = [];
  const seenTags = new Set();
  for (const submittedTag of submittedTags) {
    const tag = submittedTag.trim();
    if (!tag) continue;
    if (tag.length > 40) return { error: "Each tag must be 40 characters or fewer." };
    const normalizedTag = tag.toLowerCase();
    if (!seenTags.has(normalizedTag)) {
      tags.push(tag);
      seenTags.add(normalizedTag);
    }
  }

  return { value: { title, category, difficulty, notes, tags } };
}

const createKnowledge = async (req, res) => {
  const validation = validateKnowledgePayload(req.body);
  if (validation.error) return res.status(400).json({ success: false, message: validation.error });

  try {
    const knowledge = await Knowledge.create({
      ...validation.value,
      user: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: "Knowledge saved successfully.",
      data: knowledge,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to save knowledge right now.",
    });
  }
};

const getKnowledge = async (req, res) => {
  try {
    const { q, category, difficulty, favorite, sort = "newest" } = req.query;
    const requestedPage = positiveInteger(req.query.page, 1);
    const requestedLimit = positiveInteger(req.query.limit, DEFAULT_PAGE_SIZE);
    if (requestedPage === null || requestedLimit === null) {
      return res.status(400).json({ success: false, message: "Page and limit must be positive whole numbers." });
    }
    if (typeof q !== "undefined" && (typeof q !== "string" || q.trim().length > MAX_SEARCH_LENGTH)) {
      return res.status(400).json({ success: false, message: `Search must be ${MAX_SEARCH_LENGTH} characters or fewer.` });
    }
    if (typeof category !== "undefined" && (typeof category !== "string" || category.length > 100)) {
      return res.status(400).json({ success: false, message: "Choose a valid category." });
    }
    if (typeof difficulty !== "undefined" && !VALID_DIFFICULTIES.includes(difficulty)) {
      return res.status(400).json({ success: false, message: "Choose a valid difficulty." });
    }
    if (typeof favorite !== "undefined" && !["true", "false"].includes(favorite)) {
      return res.status(400).json({ success: false, message: "Favorite filter must be true or false." });
    }
    if (typeof sort !== "string" || !Object.hasOwn(SORT_OPTIONS, sort)) {
      return res.status(400).json({ success: false, message: "Choose a valid sort order." });
    }

    const filter = { user: req.user._id };
    const search = typeof q === "string" ? q.trim() : "";
    if (search) {
      const expression = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ title: expression }, { notes: expression }];
    }
    if (typeof category === "string" && category.trim()) {
      const normalizedCategory = category.trim();
      filter.category = {
        $regex: escapeRegex(normalizedCategory),
        $options: "i",
      };
    }
    if (typeof difficulty === "string") filter.difficulty = difficulty;
    if (favorite === "true") {
      filter.isFavorite = true;
    } else if (favorite === "false") {
      const favoriteConditions = [{ isFavorite: false }, { isFavorite: { $exists: false } }];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: favoriteConditions }];
        delete filter.$or;
      } else {
        filter.$or = favoriteConditions;
      }
    }

    const totalCount = await Knowledge.countDocuments(filter);
    const totalPages = Math.ceil(totalCount / Math.min(requestedLimit, MAX_PAGE_SIZE));
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
    const limit = Math.min(requestedLimit, MAX_PAGE_SIZE);
    const knowledge = await Knowledge.find(filter)
      .sort(SORT_OPTIONS[sort])
      .skip((page - 1) * limit)
      .limit(limit);

    res.status(200).json({
      success: true,
      count: totalCount,
      totalCount,
      page,
      limit,
      totalPages,
      data: knowledge,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve knowledge right now.",
    });
  }
};

const deleteKnowledge = async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid knowledge ID.",
    });
  }

  try {
    const knowledge = await Knowledge.findOneAndDelete({ _id: req.params.id, user: req.user._id });

    if (!knowledge) {
      return res.status(404).json({
        success: false,
        message: "Knowledge not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Knowledge deleted successfully.",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to delete knowledge right now.",
    });
  }
};

const updateKnowledge = async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid knowledge ID.",
    });
  }

  const validation = validateKnowledgePayload(req.body);
  if (validation.error) return res.status(400).json({ success: false, message: validation.error });

  try {
    const knowledge = await Knowledge.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: validation.value },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!knowledge) {
      return res.status(404).json({
        success: false,
        message: "Knowledge not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Knowledge updated successfully.",
      data: knowledge,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to update knowledge right now.",
    });
  }
};

const updateKnowledgeFavorite = async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid knowledge ID." });
  }
  if (typeof req.body?.isFavorite !== "boolean") {
    return res.status(400).json({ success: false, message: "Favorite status must be true or false." });
  }

  try {
    const knowledge = await Knowledge.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: { isFavorite: req.body.isFavorite } },
      { returnDocument: "after", runValidators: true }
    );
    if (!knowledge) {
      return res.status(404).json({ success: false, message: "Knowledge not found." });
    }
    return res.json({ success: true, data: knowledge });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to update favorite right now." });
  }
};

const getKnowledgeStats = async (req, res) => {
  try {
    const totalKnowledge = await Knowledge.countDocuments({ user: req.user._id });

    const recentKnowledge = await Knowledge.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      success: true,
      totalKnowledge,
      recentKnowledge,
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch knowledge stats",
    });
  }
};

module.exports = {
  createKnowledge,
  getKnowledge,
  deleteKnowledge,
  updateKnowledge,
  updateKnowledgeFavorite,
  getKnowledgeStats,
};
