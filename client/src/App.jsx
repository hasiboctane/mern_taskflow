// client/src/App.jsx
// The app's routing tree. react-router v7 maps URL paths to page components:
//   "/"            → <HomePage/>
//   "/login"       → <LoginPage/>           "/register" → <RegisterPage/>
//   "/projects"    → <ProjectsPage/>
//   "/projects/:projectId" → <ProjectDetailPage/>   (:projectId = route param)
//   everything else       → <NotFoundPage/> (catch-all)
//
// BrowserRouter keeps the URL in sync with React state using the History API
// (no full page reloads) — the SPA behavior that makes the frontend feel like
// an app, not a set of server-rendered pages.
//
// Later phases add:
//  - a layout route (<Layout/> with <Outlet/>) for shared nav bars,
//  - protected routes (Phase 16) that redirect unauthenticated visitors.
import { BrowserRouter, Routes, Route } from "react-router-dom";
import HomePage from "./pages/HomePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import ProjectsPage from "./pages/ProjectsPage.jsx";
import ProjectDetailPage from "./pages/ProjectDetailPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;