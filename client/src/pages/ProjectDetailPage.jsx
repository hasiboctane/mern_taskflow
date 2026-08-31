// client/src/pages/ProjectDetailPage.jsx
// Placeholder — Phase 15+ fetches a project and its tasks by :projectId.
// useParams mirrors the backend's /projects/:projectId/tasks pathing.
import { useParams } from "react-router-dom";

export default function ProjectDetailPage() {
  const { projectId } = useParams();
  return (
    <main style={{ fontFamily: "sans-serif", maxWidth: 640, margin: "0 auto", padding: 24 }}>
      <h1>Project {projectId}</h1>
      <p style={{ color: "#666" }}>
        Detail view (tasks, members) comes later — this page proves URL
        params work end to end.
      </p>
    </main>
  );
}