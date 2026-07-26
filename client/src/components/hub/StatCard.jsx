import "./StatCard.css";

function StatCard({
  title,
  value,
  icon,
  color,
}) {
  return (
    <div className="stat-card">

      <div
        className="stat-icon"
        style={{ background: color }}
      >
        {icon}
      </div>

      <div className="stat-content">

        <p>{title}</p>

        <h2>{value}</h2>

      </div>

    </div>
  );
}

export default StatCard;