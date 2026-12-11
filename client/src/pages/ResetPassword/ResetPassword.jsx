import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import api from "../../services/api";
import AuthFlowPage from "../../components/auth/AuthFlowPage";

function takeTokenFromFragment() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
  return token;
}

export default function ResetPassword() {
  const started = useRef(false);
  const { clearUser } = useAuth();
  const [token, setToken] = useState("");
  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    setToken(takeTokenFromFragment() || "");
  }, []);

  const submit = async event => {
    event.preventDefault();
    setError("");
    if (!token) return setError("This password reset link is invalid or expired.");
    if (form.password !== form.confirmPassword) return setError("The passwords do not match.");
    setBusy(true);
    try {
      await api.post("/auth/reset-password", { token, password: form.password });
      setToken("");
      clearUser();
      setSuccess(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to reset your password. Request a new link and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFlowPage
      eyebrow="CHOOSE A NEW PASSWORD"
      title={success ? "Password updated." : <>Create a new<br />password.</>}
      subtitle={success ? "Your existing sessions have been signed out. Sign in with your new password." : "Use at least 10 characters, including uppercase, lowercase and a number."}
      footer={!success}
    >
      {success ? <Link className="auth-button-link" to="/login">Back to sign in</Link> : (
        <form onSubmit={submit} className="auth-form">
          <label>New password<input type="password" autoComplete="new-password" minLength={10} maxLength={72} value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} required /></label>
          <label>Confirm new password<input type="password" autoComplete="new-password" minLength={10} maxLength={72} value={form.confirmPassword} onChange={event => setForm({ ...form, confirmPassword: event.target.value })} required /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button disabled={busy}>{busy ? "Updating…" : "Reset password"}</button>
        </form>
      )}
    </AuthFlowPage>
  );
}
