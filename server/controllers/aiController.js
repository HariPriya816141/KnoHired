const { generateResponse } = require("../services/geminiService");
const CoachHistory = require("../models/coachHistoryModel");

// Generate AI Response
const coachAI = async (req, res) => {
  try {
    const { topic, action } = req.body;

    if (typeof topic !== "string" || !topic.trim() || topic.length > 160 || typeof action !== "string" || !["Explain", "Summarize", "Interview Questions"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Topic and action are required.",
      });
    }

    // Get AI response
    const prompt = `
You are an expert software engineering interview coach.

Topic:
${topic.trim()}

Task:
${action}

Provide your answer in this format:

# 1. Simple Explanation

# 2. Real-world Example

# 3. Common Mistakes

# 4. Interview Questions

# 5. Quick Revision Points

Keep the explanation beginner friendly.
Use Markdown formatting.
`;

    const response = await generateResponse(prompt);

    // Save to MongoDB
    await CoachHistory.create({
      user: req.user._id,
      topic,
      action,
      response,
    });

    // Send response to frontend
    res.status(200).json({
      success: true,
      response,
    });
  } catch (error) {
    console.error("AI request failed:", error?.name || "unknown error");

    res.status(500).json({
      success: false,
      message: "AI request failed.",
    });
  }
};

// Get AI History
const getHistory = async (req, res) => {
  try {
    const history = await CoachHistory.find({ user: req.user._id }).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      history,
    });
  } catch (error) {
    console.error("Coach history lookup failed:", error?.name || "unknown error");

    res.status(500).json({
      success: false,
      message: "Failed to fetch history.",
    });
  }
};

const getCoachStats = async (req, res) => {

    try{

        const totalSessions =
        await CoachHistory.countDocuments({ user: req.user._id });

        const recentSessions =
        await CoachHistory.find({ user: req.user._id })
        .sort({createdAt:-1})
        .limit(5);

        res.json({
            success:true,
            totalSessions,
            recentSessions
        });

    }

    catch(error){

        res.status(500).json({
            success:false,
            message:"Failed to fetch coach stats"
        });

    }

}

module.exports = {
  coachAI,
  getHistory,
  getCoachStats,
};
