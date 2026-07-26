import { useState } from "react";
import "./CoachInput.css";

function CoachInput({ onSubmit, loading }) {
  const [topic, setTopic] = useState("");
  const [action, setAction] = useState("Explain");

  if (loading) return;

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!topic.trim()) {
      alert("Please enter a topic.");
      return;
    }

    onSubmit(topic, action);
    setTopic("")
  };

  return (
    <form className="coach-input" onSubmit={handleSubmit}>
      <textarea
        placeholder="Enter a topic or paste your notes...
Example: React useEffect"
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
      />

      <div className="coach-controls">
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          <option>Explain</option>
          <option>Interview Questions</option>
          <option>Summarize</option>
        </select>

        <button type="submit" disabled={loading}>
          {loading ? "Generating..." : "Generate"}
        </button>
      </div>
    </form>
  );
}

export default CoachInput;
