import { useNavigate } from "react-router-dom";
import { FiPlus } from "react-icons/fi";
import "./Topbar.css";

function Topbar() {
  const navigate = useNavigate();

  return (
    <header className="topbar">
      <div className="hero-text">
        <h3>Good Evening 👋</h3>
        <p>Capture • Learn • Practice • Get Hired</p>
      </div>

      <button onClick={() => navigate("/capture")}>
        <FiPlus />
        Capture Knowledge
      </button>
    </header>
  );
}

export default Topbar;