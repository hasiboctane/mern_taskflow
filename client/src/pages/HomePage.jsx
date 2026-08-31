// client/src/pages/HomePage.jsx
// The public landing: what taskflow is, plus links to login/register.
// Phase 16 will turn "Sign up / Log in" into real forms; auth-gating these
// links comes with the protected-route work.
import { Link } from "react-router-dom";

export default function HomePage() {
  return (
    <main style={{ fontFamily: "sans-serif", maxWidth: 640, margin: "0 auto", padding: 24 }}>
      <h1>✅ TaskFlow</h1>
      <p>A Trello/Asana-style task &amp; project manager, built on the MERN stack.</p>
      <nav>
        <Link to="/login">Log in</Link> · <Link to="/register">Sign up</Link> ·{" "}
        <Link to="/projects">Projects</Link>
      </nav>
      <p style={{ color: "#666" }}>
        Frontend: React 19 + react-router 7 · Backend: Express + MongoDB.
      </p>
    </main>
  );
}