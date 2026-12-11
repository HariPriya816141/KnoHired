import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import "../Auth.css";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault(); setError(""); setVerificationRequired(false); setBusy(true);
    try { await login(form); navigate(location.state?.from?.pathname || "/", { replace: true }); }
    catch (err) {
      const response = err.response?.data;
      setError(response?.message || "Unable to log in. Please try again.");
      setVerificationRequired(response?.code === "EMAIL_VERIFICATION_REQUIRED");
    }
    finally { setBusy(false); }
  };

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link to="/login" className="auth-brand">KnoHired<span>.</span></Link>
        <p className="auth-eyebrow">WELCOME BACK</p>
        <h1>Pick up where<br />you left off.</h1>
        <p className="auth-subtitle">Your learning workspace is ready when you are.</p>
        <form onSubmit={submit} className="auth-form">
          <label>Email address<input name="email" type="email" autoComplete="email" value={form.email} onChange={update} placeholder="you@example.com" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" value={form.password} onChange={update} placeholder="Enter your password" required /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <p className="auth-forgot"><Link to="/forgot-password">Forgot password?</Link></p>
          {verificationRequired && <p className="auth-verification-link"><Link to="/verify-email/pending" state={{ email: form.email }}>Resend verification email</Link></p>}
          <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="auth-switch">New to KnoHired? <Link to="/signup">Create an account</Link></p>
        <p className="auth-privacy">Your workspace is private and accessible only after signing in.</p>
      </section>
      <aside className="auth-aside"><div className="auth-aside-content"><span>LEARN · REMEMBER · GET HIRED</span><h2>Make every<br />learning session<br /><em>count.</em></h2><p>Keep your knowledge, practice and progress together in one focused space.</p></div><div className="auth-aside-footer">KnoHired · Your personal learning space</div></aside>
    </main>
  );
}
