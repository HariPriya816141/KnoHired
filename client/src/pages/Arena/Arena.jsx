import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import api from "../../services/api";
import ArenaHistory from "../../components/arena/ArenaHistory";
import "./Arena.css";

function Arena() {
  const [category, setCategory] = useState("React");
  const [difficulty, setDifficulty] = useState("Medium");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState("");

  const generateQuestions = async () => {
    try {
      setLoading(true);

      const res = await api.post("/arena", {
        category,
        difficulty,
      });

      setResponse(res.data.response);
    } catch (error) {
      console.error(error);
      alert("Failed to generate interview questions.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="arena-page">
      <div className="arena-header">
        <h1>🎯 Interview Arena</h1>
        <p>
          Practice AI-generated interview questions before your next interview.
        </p>
      </div>

      <div className="arena-main">

        <div className="arena-left">

          <div className="arena-card">
            <div className="arena-controls">

              <div>
                <label>Category</label>

                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option>React</option>
                  <option>JavaScript</option>
                  <option>Node.js</option>
                  <option>Express.js</option>
                  <option>MongoDB</option>
                  <option>SQL</option>
                  <option>Java</option>
                  <option>HR</option>
                </select>
              </div>

              <div>
                <label>Difficulty</label>

                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                >
                  <option>Easy</option>
                  <option>Medium</option>
                  <option>Hard</option>
                </select>
              </div>

              <button
                onClick={generateQuestions}
                disabled={loading}
              >
                {loading ? "Generating..." : "Generate Questions"}
              </button>

            </div>
          </div>

          {response && (
            <div className="arena-response">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {response}
              </ReactMarkdown>
            </div>
          )}

        </div>

        <div className="arena-right">

          <ArenaHistory
            onSelect={(item) => setResponse(item.response)}
          />

        </div>

      </div>
    </div>
  );
}

export default Arena;