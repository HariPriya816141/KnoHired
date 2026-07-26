const ArenaHistory = require("../models/arenaHistoryModel");
const { generateResponse } = require("../services/geminiService");

const generateInterview = async (req, res) => {
  try {
    const { category, difficulty } = req.body;

    const prompt = `
You are a Senior Software Engineering Interviewer.

Generate exactly 10 ${difficulty}-level interview questions on ${category}.

For EACH question follow this format:

## Question

<Question>

## Ideal Answer

<Answer>

## Interview Tip

<One practical tip>

Rules:

- Use Markdown formatting.
- Focus ONLY on interview preparation.
- Do NOT explain the topic separately.
- Do NOT add introductions or conclusions.
- Number the questions from 1 to 10.
`;

    const response = await generateResponse(prompt);
    await ArenaHistory.create({
      category,
      difficulty,
      response,
    });
    res.json({
      success: true,
      response,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to generate interview questions.",
    });
  }
};

const getArenaHistory = async (req, res) => {
  try {
    const history = await ArenaHistory.find().sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      history,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch arena history.",
    });
  }
};

const getArenaStats = async(req,res)=>{

    try{

        const totalSessions =
        await ArenaHistory.countDocuments();

        const recentSessions =
        await ArenaHistory.find()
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

            message:"Failed"

        })

    }

}


module.exports = {
  generateInterview,
  getArenaHistory,
  getArenaStats,
};
