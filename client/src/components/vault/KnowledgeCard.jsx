import "./KnowledgeCard.css";

const KnowledgeCard = ({ knowledge, onDelete, onEdit, onFavorite, favoritePending, deletePending }) => {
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
        {(knowledge.tags || []).map((tag, index) => (
          <span key={index}>#{tag}</span>
        ))}
      </div>

      <div className="knowledge-footer">
        <small>
          📅 {new Date(knowledge.createdAt).toLocaleDateString()}
        </small>

        <div className="card-actions">
          <button
            className={`favorite-btn${knowledge.isFavorite ? " is-favorite" : ""}`}
            type="button"
            onClick={() => onFavorite(knowledge)}
            disabled={favoritePending}
            aria-pressed={Boolean(knowledge.isFavorite)}
            aria-label={`${knowledge.isFavorite ? "Remove" : "Add"} ${knowledge.title} ${knowledge.isFavorite ? "from" : "to"} favorites`}
          >
            {favoritePending ? "Saving..." : `${knowledge.isFavorite ? "★" : "☆"} Favorite`}
          </button>
          <button
            className="edit-btn"
            type="button"
            onClick={() => onEdit(knowledge)}
          >
            ✏ Edit
          </button>

          <button
            className="delete-btn"
            type="button"
            onClick={() => onDelete(knowledge._id)}
            disabled={deletePending}
          >
            {deletePending ? "Deleting..." : "🗑 Delete"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default KnowledgeCard;
