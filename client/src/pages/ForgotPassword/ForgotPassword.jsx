import { useState } from "react";
import api from "../../services/api";
import AuthFlowPage from "../../components/auth/AuthFlowPage";

const genericMessage = "If an account matches that email, we'll attempt to send a password reset link.";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async event => {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setMessage(data.message || genericMessage);
    } catch (requestError) {
      if (requestError.response?.status === 429) setError("Too many requests. Please wait before trying again.");
      else setMessage(genericMessage);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFlowPage
      eyebrow="PASSWORD RECOVERY"
      title={<>Get back<br />into your account.</>}
      subtitle="Enter the email address for your account. If it matches, we’ll attempt to send a password reset link."
    >
      <form onSubmit={submit} className="auth-form">
        <label>Email address<input name="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} /></label>
        {message && <p className="auth-success" role="status">{message} If email delivery is available, check your inbox and spam folder.</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
      </form>
      <p className="auth-hint auth-flow-hint">In development, reset links are shown by the backend’s local email preview.</p>
    </AuthFlowPage>
  );
}
