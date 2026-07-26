import "./RecentKnowledge.css";
import { FiBook, FiArrowRight } from "react-icons/fi";
import { useNavigate } from "react-router-dom";

function RecentKnowledge({ knowledge = [] }) {
  const navigate = useNavigate();

  return (
    <section className="recent-knowledge">

      <div className="section-header">

        <h2>Recent Knowledge</h2>

        <p>Your latest captured concepts.</p>

      </div>

      <div className="knowledge-list">

        {knowledge.length === 0 ? (

          <div className="knowledge-item">

            <div className="knowledge-icon">
              <FiBook />
            </div>

            <div className="knowledge-content">

              <h3>No Knowledge Found</h3>

              <p>
                Start capturing concepts to build your vault.
              </p>

            </div>

          </div>

        ) : (

          knowledge.map((item) => (

            <div
              className="knowledge-item"
              key={item._id}
              onClick={() => navigate("/vault")}
              style={{ cursor: "pointer" }}
            >

              <div className="knowledge-icon">
                <FiBook />
              </div>

              <div className="knowledge-content">

                <h3>{item.title}</h3>

                <p>
                  {item.category} • {item.difficulty}
                </p>

              </div>

              <div className="knowledge-time">

                <span>
                  {new Date(item.createdAt).toLocaleDateString()}
                </span>

                <FiArrowRight />

              </div>

            </div>

          ))

        )}

      </div>

    </section>
  );
}

export default RecentKnowledge;