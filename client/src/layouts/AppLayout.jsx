import { Outlet } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";
import Topbar from "../components/layout/Topbar";
import "./AppLayout.css";

function AppLayout() {
  return (
    <div className="app-layout">

      <Sidebar />

      <div className="main-content">

        <Topbar />

        <main className="page-content">
          <Outlet />
        </main>

      </div>

    </div>
  );
}

export default AppLayout;