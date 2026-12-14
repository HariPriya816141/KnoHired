import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import api from "../../services/api";
import AuthFlowPage from "../../components/auth/AuthFlowPage";

export default function EmailVerificationPending() {
  const location = useLocation();
  const { user } = useAuth();
  const [email, setEmail] = useState(location.state?.email || user?.email || "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const resend = async event => {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/resend-verification", { email });
      setMessage(data.message);
    } catch {
      setError("We could not process that request. Please wait a moment and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFlowPage
      eyebrow="CHECK YOUR EMAIL"
      title={<>One last step<br />to your workspace.</>}
      subtitle="Verify your email address to finish setting up a new account. Legacy accounts can verify at any time while keeping their existing access."
    >
      {location.state?.emailRequestAccepted === false && <p className="auth-notice" role="status">The account was created, but the email service is not available. You can try resending after it is configured.</p>}
      <form onSubmit={resend} className="auth-form">
        <label>Email address<input name="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} /></label>
        {message && <p className="auth-success" role="status">{message}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Sending…" : "Resend verification link"}</button>
      </form>
      <p className="auth-hint auth-flow-hint">If email is configured, check your inbox and spam folder. Local email delivery is disabled unless the email API is configured.</p>
    </AuthFlowPage>
  );
}
