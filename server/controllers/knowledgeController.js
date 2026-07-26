const Knowledge = require("../models/knowledge");

const createKnowledge = async (req, res) => {
  try {
    const { title, category, difficulty, notes, tags } = req.body;

    const knowledge = await Knowledge.create({
      title,
      category,
      difficulty,
      notes,
      tags,
    });

    res.status(201).json({
      success: true,
      message: "Knowledge saved successfully.",
      data: knowledge,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getKnowledge = async (req, res) => {
  try {
    const knowledge = await Knowledge.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: knowledge.length,
      data: knowledge,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const deleteKnowledge = async (req, res) => {
  try {
    const knowledge = await Knowledge.findByIdAndDelete(req.params.id);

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
      message: error.message,
    });
  }
};

const updateKnowledge = async (req, res) => {
  try {
    const knowledge = await Knowledge.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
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
      message: error.message,
    });
  }
};

const getKnowledgeStats = async (req, res) => {
  try {
    const totalKnowledge = await Knowledge.countDocuments();

    const recentKnowledge = await Knowledge.find()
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
  getKnowledgeStats,
};