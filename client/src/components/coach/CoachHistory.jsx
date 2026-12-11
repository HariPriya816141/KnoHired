import { useEffect, useState } from "react";
import api from "../../services/api";
import "./CoachHistory.css";

function CoachHistory({onSelect}) {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    let active = true;
    api.get("/history")
      .then((res) => { if (active) setHistory(res.data.history); })
      .catch((error) => console.error(error));
    return () => { active = false; };
  }, []);

  return (
    <div className="coach-history">
      <h2>📚 Coach History</h2>

      {history.length === 0 ? (
        <p>No history yet.</p>
      ) : (
        history.map((item) => (
          <div className="history-card" key={item._id} onClick={() => onSelect(item)}>
            <h4>{item.topic}</h4>
            <span>{item.action}</span>
            <p>{new Date(item.createdAt).toLocaleString()}</p>
          </div>
        ))
      )}
    </div>
  );
}

export default CoachHistory;
