import "./ContinueCard.css";
import { FiArrowRight } from "react-icons/fi";

function ContinueCard({
  title,
  description,
  progress,
  confidence,
}) {
  return (
    <div className="continue-card">

      <div className="continue-top">

        <div>

          <h3>{title}</h3>

          <p>{description}</p>

        </div>

        <span>{confidence}%</span>

      </div>

      <div className="progress-bar">

        <div
          className="progress-fill"
          style={{ width: `${progress}%` }}
        ></div>

      </div>

      <button className="continue-btn">

        Resume Learning

        <FiArrowRight />

      </button>

    </div>
  );
}

export default ContinueCard;