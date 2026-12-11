import { Link } from "react-router-dom";
import "../../pages/Auth.css";
import "../../pages/AuthFlows.css";

export default function AuthFlowPage({ eyebrow, title, subtitle, children, footer = true }) {
  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link to="/login" className="auth-brand">KnoHired<span>.</span></Link>
        <p className="auth-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="auth-subtitle">{subtitle}</p>
        {children}
        {footer && <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>}
      </section>
      <aside className="auth-aside">
        <div className="auth-aside-content">
          <span>LEARN · REMEMBER · GET HIRED</span>
          <h2>Turn what you<br />learn into what<br /><em>you know.</em></h2>
          <p>Your learning workspace stays private and ready for your next opportunity.</p>
        </div>
        <div className="auth-aside-footer">KnoHired · Your personal learning space</div>
      </aside>
    </main>
  );
}
