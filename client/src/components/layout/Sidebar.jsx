import { NavLink } from "react-router-dom";
import {
  FiHome,
  FiBookOpen,
  FiArchive,
  FiTarget,
  FiMic,
  FiTrendingUp,
} from "react-icons/fi";

import "./Sidebar.css";

function Sidebar() {
  const menuItems = [
    { name: "Hub", path: "/", icon: <FiHome /> },
    { name: "Capture", path: "/capture", icon: <FiBookOpen /> },
    { name: "Vault", path: "/vault", icon: <FiArchive /> },
    { name: "Coach", path: "/coach", icon: <FiTarget /> },
    { name: "Arena", path: "/arena", icon: <FiMic /> },
    { name: "Journey", path: "/journey", icon: <FiTrendingUp /> },
  ];

  return (
    <aside className="sidebar">
      <div className="logo">
        <h2>KnoHired</h2>
        <span>Learn • Remember • Get Hired</span>
      </div>

      <nav>
        {menuItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/"}
            className={({ isActive }) =>
              isActive ? "menu-item active" : "menu-item"
            }
          >
            <span className="menu-icon">{item.icon}</span>
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;