const express = require("express");

const router = express.Router();

const {
  generateInterview,
  getArenaHistory,
  getArenaStats,
} = require("../controllers/arenaController");

router.post("/arena", generateInterview);

router.get("/arena/history", getArenaHistory);

router.get("/arena/stats", getArenaStats)

module.exports = router;