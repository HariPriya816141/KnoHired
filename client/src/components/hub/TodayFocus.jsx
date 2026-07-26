import "./TodayFocus.css";
import { FiClock, FiArrowRight } from "react-icons/fi";
import { useNavigate } from "react-router-dom";

function TodayFocus({ knowledge }) {
  const navigate = useNavigate();

  if (!knowledge) {
    return (
      <section className="today-focus">
        <div className="focus-left">
          <span className="focus-badge">
            Today's Focus
          </span>

          <h2>No knowledge yet</h2>

          <p>
            Capture your first concept to begin your learning journey.
          </p>

          <div className="focus-meta">
            <span>
              <FiClock />
              Start now
            </span>

            <span className="coach-tag">
              Ready to Learn
            </span>
          </div>
        </div>

        <button onClick={() => navigate("/capture")}>
          Capture Knowledge
          <FiArrowRight />
        </button>
      </section>
    );
  }

  return (
    <section className="today-focus">
      <div className="focus-left">
        <span className="focus-badge">
          Today's Focus
        </span>

        <h2>{knowledge.title}</h2>

        <p>
          {knowledge.notes.length > 150
            ? knowledge.notes.substring(0, 150) + "..."
            : knowledge.notes}
        </p>

        <div className="focus-meta">
          <span>
            <FiClock />
            {knowledge.category}
          </span>

          <span className="coach-tag">
            {knowledge.difficulty}
          </span>
        </div>
      </div>

      <button onClick={() => navigate("/vault")}>
        Resume Learning
        <FiArrowRight />
      </button>
    </section>
  );
}

export default TodayFocus;