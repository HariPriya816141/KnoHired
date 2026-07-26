const express = require("express");

const {
  createKnowledge,
  getKnowledge,
  deleteKnowledge,
  updateKnowledge,
  getKnowledgeStats,
} = require("../controllers/knowledgeController");

const router = express.Router();

router.get("/", getKnowledge);

router.post("/", createKnowledge);

router.put("/:id", updateKnowledge);

router.delete("/:id", deleteKnowledge);

router.get("/stats", getKnowledgeStats)

module.exports = router;