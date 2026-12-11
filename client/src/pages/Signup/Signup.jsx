import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import "../Auth.css";

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const result = await signup(form);
      navigate("/verify-email/pending", {
        replace: true,
        state: { email: result.user.email, emailRequestAccepted: result.emailRequestAccepted },
      });
    }
    catch (err) { setError(err.response?.data?.message || "Unable to create your account. Please try again."); }
    finally { setBusy(false); }
  };

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link to="/login" className="auth-brand">KnoHired<span>.</span></Link>
        <p className="auth-eyebrow">START YOUR JOURNEY</p>
        <h1>Build better<br />learning habits.</h1>
        <p className="auth-subtitle">Create your private workspace and make your preparation count.</p>
        <form onSubmit={submit} className="auth-form">
          <label>Full name<input name="name" autoComplete="name" value={form.name} onChange={update} placeholder="Your name" minLength={2} maxLength={60} required /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" value={form.email} onChange={update} placeholder="you@example.com" required /></label>
          <label>Password<input name="password" type="password" autoComplete="new-password" value={form.password} onChange={update} placeholder="At least 10 characters" minLength={10} required /></label>
          <p className="auth-hint">Use at least 10 characters, including uppercase, lowercase and a number.</p>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
        <p className="auth-privacy">Your account data is kept separate from other users.</p>
      </section>
      <aside className="auth-aside"><div className="auth-aside-content"><span>LEARN · REMEMBER · GET HIRED</span><h2>Turn what you<br />learn into what<br /><em>you know.</em></h2><p>Save concepts, learn with AI and prepare for your next opportunity.</p></div><div className="auth-aside-footer">KnoHired · Your personal learning space</div></aside>
    </main>
  );
}
