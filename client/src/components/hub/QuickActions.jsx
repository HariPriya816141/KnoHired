import "./QuickActions.css";
import { useNavigate } from "react-router-dom";

import {
  FiPlusCircle,
  FiBookOpen,
  FiTarget,
  FiMic,
} from "react-icons/fi";

function QuickActions() {
  const navigate = useNavigate();

  const actions = [
    {
      title: "Capture",
      icon: <FiPlusCircle />,
      path: "/capture",
    },
    {
      title: "Vault",
      icon: <FiBookOpen />,
      path: "/vault",
    },
    {
      title: "Coach",
      icon: <FiTarget />,
      path: "/coach",
    },
    {
      title: "Arena",
      icon: <FiMic />,
      path: "/arena",
    },
  ];

  return (
    <section className="quick-actions">

      <div className="section-heading">

        <h3>Quick Actions</h3>

        <p>Jump into your most-used features.</p>

      </div>

      <div className="action-grid">

        {actions.map((action) => (
          <div
            key={action.title}
            className="action-card"
            onClick={() => navigate(action.path)}
          >
            <div className="action-icon">
              {action.icon}
            </div>

            <h3>{action.title}</h3>
          </div>
        ))}

      </div>

    </section>
  );
}

export default QuickActions;