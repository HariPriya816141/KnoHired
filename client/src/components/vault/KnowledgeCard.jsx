import "./KnowledgeCard.css";

const KnowledgeCard = ({ knowledge, onDelete, onEdit}) => {
  return (
    <div className="knowledge-card">
      <div className="knowledge-header">
        <div>
          <h3>{knowledge.title}</h3>
          <p className="category">{knowledge.category}</p>
        </div>

        <span className={`difficulty ${knowledge.difficulty.toLowerCase()}`}>
          {knowledge.difficulty}
        </span>
      </div>

      <p className="notes">{knowledge.notes}</p>

      <div className="tags">
        {knowledge.tags.map((tag, index) => (
          <span key={index}>#{tag}</span>
        ))}
      </div>

      <div className="knowledge-footer">
        <small>
          📅 {new Date(knowledge.createdAt).toLocaleDateString()}
        </small>

        <div className="card-actions">
          <button
            className="edit-btn"
            onClick={() => onEdit(knowledge)}
          >
            ✏ Edit
          </button>

          <button
            className="delete-btn"
            onClick={() => onDelete(knowledge._id)}
          >
            🗑 Delete
          </button>
        </div>
      </div>
    </div>
  );
};

export default KnowledgeCard;