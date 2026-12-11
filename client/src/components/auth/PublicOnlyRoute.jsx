import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/useAuth";

export default function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="auth-loading">Loading…</div>;
  return user ? <Navigate to="/" replace /> : <Outlet />;
}
