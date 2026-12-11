import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import api from "../../services/api";
import AuthFlowPage from "../../components/auth/AuthFlowPage";

function clearTokenFragment() {
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
}

export default function VerifyEmail() {
  const started = useRef(false);
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token") || "");
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState(token ? "verifying" : "error");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    clearTokenFragment();
    if (!token) return;

    api.post("/auth/verify-email", { token })
      .then(async () => {
        if (user) {
          try { await refreshUser(); } catch { /* Verification succeeded even if the existing session has expired. */ }
        }
        setState("success");
      })
      .catch(() => setState("error"));
  }, [refreshUser, token, user]);

  return (
    <AuthFlowPage
      eyebrow={state === "success" ? "EMAIL VERIFIED" : "EMAIL VERIFICATION"}
      title={state === "verifying" ? "Checking your link…" : state === "success" ? "You’re all set." : "This link did not work."}
      subtitle={state === "verifying" ? "We’re securely checking your verification link." : state === "success" ? "Your email address is verified. You can now sign in and continue." : "The link may have expired or already been used. Request a new one and try again."}
      footer={false}
    >
      {state === "success"
        ? <Link className="auth-button-link" to={user ? "/" : "/login"}>{user ? "Continue to workspace" : "Sign in"}</Link>
        : state === "error" && <Link className="auth-button-link" to="/verify-email/pending">Request another link</Link>}
      {state === "error" && <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>}
    </AuthFlowPage>
  );
}
