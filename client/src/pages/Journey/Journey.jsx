import { useEffect, useState } from "react";
import api from "../../services/api";
import "./Journey.css";

const Journey = () => {
  const [knowledge, setKnowledge] = useState({
    totalKnowledge: 0,
    recentKnowledge: [],
  });

  const [coach, setCoach] = useState({
    totalSessions: 0,
    recentSessions: [],
  });

  const [arena, setArena] = useState({
    totalSessions: 0,
    recentSessions: [],
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/knowledge/stats"),
      api.get("/coach/stats"),
      api.get("/arena/stats"),
    ])
      .then(([knowledgeRes, coachRes, arenaRes]) => {
        if (!active) return;
        setKnowledge(knowledgeRes.data);
        setCoach(coachRes.data);
        setArena(arenaRes.data);
      })
      .catch((error) => console.error(error));
    return () => { active = false; };
  }, []);

  return (
    <div className="journey-page">
      {/* <div className="journey-header">
        <h1>📈 Learning Journey</h1>
        <p>Track your learning progress across KnoHired.</p>
      </div> */}

      {/* Stats Cards */}
      <div className="stats-grid">

        <div className="stat-card">
          <h2>📚 Knowledge</h2>
          <span>{knowledge.totalKnowledge}</span>
          <p>Concepts Captured</p>
        </div>

        <div className="stat-card">
          <h2>🤖 AI Coach</h2>
          <span>{coach.totalSessions}</span>
          <p>Learning Sessions</p>
        </div>

        <div className="stat-card">
          <h2>🎯 Arena</h2>
          <span>{arena.totalSessions}</span>
          <p>Interview Sessions</p>
        </div>

      </div>

      {/* Recent Activity */}
      <div className="journey-grid">

        <div className="journey-card">
          <h2>📚 Recent Knowledge</h2>

          {knowledge.recentKnowledge.length === 0 ? (
            <p>No knowledge captured yet.</p>
          ) : (
            knowledge.recentKnowledge.map((item) => (
              <div key={item._id} className="journey-item">
                <strong>{item.title}</strong>
                <span>{item.category}</span>
              </div>
            ))
          )}
        </div>

        <div className="journey-card">
          <h2>🤖 Recent Coach Sessions</h2>

          {coach.recentSessions.length === 0 ? (
            <p>No coach sessions yet.</p>
          ) : (
            coach.recentSessions.map((item) => (
              <div key={item._id} className="journey-item">
                <strong>{item.topic}</strong>
                <span>{item.action}</span>
              </div>
            ))
          )}
        </div>

        <div className="journey-card">
          <h2>🎯 Recent Arena Sessions</h2>

          {arena.recentSessions.length === 0 ? (
            <p>No arena sessions yet.</p>
          ) : (
            arena.recentSessions.map((item) => (
              <div key={item._id} className="journey-item">
                <strong>{item.category}</strong>
                <span>{item.difficulty}</span>
              </div>
            ))
          )}
        </div>

      </div>
    </div>
  );
};

export default Journey;
