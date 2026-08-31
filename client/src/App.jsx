// Phase 14 — starter App. This is the root component of the frontend.
// A minimal TaskFlow landing so we have something to render while we
// build out pages/ components/ hooks/ context/ api/ over the next phases.
function App() {
  return (
    <main style={{ fontFamily: "sans-serif", maxWidth: 640, margin: "0 auto", padding: 24 }}>
      <h1>✅ TaskFlow</h1>
      <p>
        The React frontend is alive! Vite is serving this page with hot reload —
        edit <code>src/App.jsx</code> and watch it update instantly.
      </p>
      <p>
        Phase 15 is next: an <code>api/</code> layer that talks to the Express
        backend on port 5000.
      </p>
    </main>
  );
}

export default App;