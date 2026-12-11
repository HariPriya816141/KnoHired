import { useEffect, useState } from "react";
import "./Hub.css";

import api from "../../services/api";

import ContinueCard from "../../components/hub/ContinueCard";
import TodayFocus from "../../components/hub/TodayFocus";
import QuickActions from "../../components/hub/QuickActions";
import RecentKnowledge from "../../components/hub/RecentKnowledge";

import { FiBookOpen, FiZap, FiTarget, FiCpu } from "react-icons/fi";

import StatCard from "../../components/hub/StatCard";

function Hub() {
  const [knowledgeStats, setKnowledgeStats] = useState({
    totalKnowledge: 0,
    recentKnowledge: [],
  });

  const [coachStats, setCoachStats] = useState({
    totalSessions: 0,
  });

  const [arenaStats, setArenaStats] = useState({
    totalSessions: 0,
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
        setKnowledgeStats(knowledgeRes.data);
        setCoachStats(coachRes.data);
        setArenaStats(arenaRes.data);
      })
      .catch((error) => console.error(error));
    return () => { active = false; };
  }, []);

  const latestKnowledge = knowledgeStats.recentKnowledge[0];

  const continueLearning = knowledgeStats.recentKnowledge.slice(0, 2);

  return (
    <div className="hub">
      <TodayFocus knowledge={latestKnowledge} />

      <div className="stats-grid">
        <StatCard
          title="Knowledge"
          value={knowledgeStats.totalKnowledge}
          icon={<FiBookOpen />}
          color="#3B82F6"
        />

        <StatCard
          title="Learning Streak"
          value="7 Days"
          icon={<FiZap />}
          color="#F97316"
        />

        <StatCard
          title="Coach Sessions"
          value={coachStats.totalSessions}
          icon={<FiTarget />}
          color="#22C55E"
        />

        <StatCard
          title="Arena Sessions"
          value={arenaStats.totalSessions}
          icon={<FiCpu />}
          color="#8B5CF6"
        />
      </div>

      <QuickActions />

      <section className="continue-section">
        <div className="section-header">
          <h3>Continue Learning</h3>

          <p>Pick up where you left off.</p>
        </div>

        <div className="continue-grid">
          {continueLearning.length === 0 ? (
            <p>No knowledge available.</p>
          ) : (
            continueLearning.map((item) => (
              <ContinueCard
                key={item._id}
                title={item.title}
                description={item.notes.substring(0, 80) + "..."}
                progress={
                  item.difficulty === "Beginner"
                    ? 35
                    : item.difficulty === "Intermediate"
                      ? 70
                      : 95
                }
                confidence={
                  item.difficulty === "Beginner"
                    ? 35
                    : item.difficulty === "Intermediate"
                      ? 70
                      : 95
                }
              />
            ))
          )}
        </div>
      </section>

      <RecentKnowledge knowledge={knowledgeStats.recentKnowledge} />
    </div>
  );
}

export default Hub;
