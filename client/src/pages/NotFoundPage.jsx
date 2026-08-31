// client/src/pages/NotFoundPage.jsx
// Catch-all for unknown URLs — matches the backend's 404 JSON catch-all,
// but as a friendly React view.
import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <main style={{ fontFamily: "sans-serif", maxWidth: 640, margin: "0 auto", padding: 24 }}>
      <h1>404</h1>
      <p>That page doesn't exist.</p>
      <Link to="/">← Back home</Link>
    </main>
  );
}