import { useState } from "react";
import api from "../../services/api";

import CoachInput from "../../components/coach/CoachInput";
import CoachResponse from "../../components/coach/CoachResponse";
import CoachHistory from "../../components/coach/CoachHistory";

import "./Coach.css";

function Coach() {
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);

  const handlePrompt = async (topic, action) => {
    try {
      setLoading(true);

      setResponse({
        title: "🤖 AI Coach",
        content: "Generating your response...",
      });

      const res = await api.post("/coach", {
        topic,
        action,
      });

      setResponse({
        title: `${action} • ${topic}`,
        content: res.data.response,
      });
    } catch (error) {
      console.error(error);

      setResponse({
        title: "Error",
        content: "❌ Failed to generate AI response.",
      });
    } finally {
      setLoading(false);
    }
  };

  const openHistory = (item) => {
    setResponse({
      title: `${item.action} • ${item.topic}`,
      content: item.response,
    });
  };

  return (
    <div className="coach-page">

      {/* Header */}

      <div className="coach-header">
        <h1>🤖 AI Coach</h1>

        <p>
          Learn concepts, revise quickly and prepare for interviews using
          Google Gemini AI.
        </p>
      </div>

      {/* Main Layout */}

      <div className="coach-main">

        {/* Left */}

        <div className="coach-left">

          <CoachInput
            onSubmit={handlePrompt}
            loading={loading}
          />

          <CoachResponse
            response={response}
          />

        </div>

        {/* Right */}

        <div className="coach-right">

          <CoachHistory
            onSelect={openHistory}
          />

        </div>

      </div>

    </div>
  );
}

export default Coach;