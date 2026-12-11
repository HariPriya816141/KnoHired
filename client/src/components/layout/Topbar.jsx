import { useNavigate } from "react-router-dom";
import { FiPlus, FiLogOut } from "react-icons/fi";
import { useAuth } from "../../context/useAuth";
import "./Topbar.css";

function Topbar() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const handleLogout = async () => {
    try { await logout(); navigate("/login", { replace: true }); }
    catch (error) { console.error("Logout request failed:", error); }
  };

  return (
    <header className="topbar">
      <div className="hero-text">
        <h3>Welcome back, {user?.name?.split(" ")[0] || "Learner"} 👋</h3>
        <p>Capture • Learn • Practice • Get Hired</p>
      </div>
      <div className="topbar-actions">
        <button onClick={() => navigate("/capture")}><FiPlus /> Capture Knowledge</button>
        <button className="topbar-logout" onClick={handleLogout} title="Sign out" aria-label="Sign out"><FiLogOut /> <span>Sign out</span></button>
      </div>
    </header>
  );
}

export default Topbar;
