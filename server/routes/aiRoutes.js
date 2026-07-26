const express = require("express");

const router = express.Router();

const {
  coachAI,
  getHistory,
  getCoachStats,
} = require("../controllers/aiController");

// Generate AI response
router.post("/coach", coachAI);

// Get Coach History
router.get("/history", getHistory);

router.get("/coach/stats", getCoachStats)

module.exports = router;