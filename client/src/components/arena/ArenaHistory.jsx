import { useEffect, useState } from "react";
import api from "../../services/api";
import "./ArenaHistory.css";

function ArenaHistory({ onSelect }) {
  const [history, setHistory] = useState([]);

  const fetchHistory = async () => {
    try {
      const res = await api.get("/arena/history");
      setHistory(res.data.history);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  return (
    <div className="arena-history">
      <h2>🎯 Arena History</h2>

      {history.length === 0 ? (
        <p>No interview sessions yet.</p>
      ) : (
        history.map((item) => (
          <div
            className="arena-history-card"
            key={item._id}
            onClick={() => onSelect(item)}
          >
            <h4>{item.category}</h4>

            <span>{item.difficulty}</span>

            <p>{new Date(item.createdAt).toLocaleString()}</p>
          </div>
        ))
      )}
    </div>
  );
}

export default ArenaHistory;