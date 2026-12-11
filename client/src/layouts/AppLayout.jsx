import { Outlet } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";
import Topbar from "../components/layout/Topbar";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import "./AppLayout.css";

function AppLayout() {
  const { user } = useAuth();
  const showLegacyReminder = user?.verificationStatus === "legacy" && !user.emailVerified;

  return (
    <div className="app-layout">

      <Sidebar />

      <div className="main-content">

        {showLegacyReminder && (
          <aside className="email-verification-banner" role="status">
            <span>Your account is a legacy account. Verify your email to help protect access to your workspace.</span>
            <Link to="/verify-email/pending" state={{ email: user.email }}>Verify email</Link>
          </aside>
        )}

        <Topbar />

        <main className="page-content">
          <Outlet />
        </main>

      </div>

    </div>
  );
}

export default AppLayout;
