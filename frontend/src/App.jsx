import { Routes, Route, Navigate } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import {
  ProtectedRoute,
  RoleRoute,
} from "./components/layout/ProtectedRoute";

import Login from "./pages/auth/Login";
import Dashboard from "./pages/Dashboard";
import Leads from "./pages/Leads";
import Contacts from "./pages/Contacts";
import Pipeline from "./pages/Pipeline";
import Notes from "./pages/Notes";
import Tasks from "./pages/Tasks";
import Settings from "./pages/Settings";
import Employees from "./pages/Employees";
import Projects from "./pages/Projects";
import ProjectTasks from "./pages/ProjectTasks";
import EmployeeDashboard from "./pages/EmployeeDashboard";
import MyProjects from "./pages/MyProjects";
import MyTasks from "./pages/MyTasks";
import EmployeeProfile from "./pages/EmployeeProfile";
import Blogs from "./pages/Blogs";
import BlogEditor from "./pages/BlogEditor";
import BlogTaxonomy from "./pages/BlogTaxonomy";
import BlogAnalytics from "./pages/BlogAnalytics";
import { useAuth } from "./context/AuthContext";

function HomePage() {
  const { user } = useAuth();
  return user?.role === "owner" ? <Dashboard /> : <EmployeeDashboard />;
}

const adminOnly = (page) => (
  <RoleRoute roles={["owner"]}>{page}</RoleRoute>
);
const employeeOnly = (page) => (
  <RoleRoute roles={["user"]}>{page}</RoleRoute>
);

/* Central route table. Auth routes are public; everything else is wrapped in
   the authenticated AppLayout behind <ProtectedRoute>. */
export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />

      {/* Private */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<HomePage />} />
        <Route path="/leads" element={adminOnly(<Leads />)} />
        <Route path="/contacts" element={adminOnly(<Contacts />)} />
        <Route path="/pipeline" element={adminOnly(<Pipeline />)} />
        <Route path="/notes" element={adminOnly(<Notes />)} />
        <Route path="/tasks" element={adminOnly(<Tasks />)} />
        <Route path="/settings" element={adminOnly(<Settings />)} />
        <Route path="/employees" element={adminOnly(<Employees />)} />
        <Route path="/projects" element={adminOnly(<Projects />)} />
        <Route path="/project-tasks" element={adminOnly(<ProjectTasks />)} />
        <Route path="/my-dashboard" element={employeeOnly(<EmployeeDashboard />)} />
        <Route path="/my-projects" element={employeeOnly(<MyProjects />)} />
        <Route path="/my-tasks" element={employeeOnly(<MyTasks />)} />
        <Route path="/profile" element={employeeOnly(<EmployeeProfile />)} />
        <Route path="/blogs" element={adminOnly(<Blogs view="all" />)} />
        <Route path="/blogs/mine" element={<Blogs view="mine" />} />
        <Route path="/blogs/new" element={<BlogEditor />} />
        <Route path="/blogs/:id/edit" element={<BlogEditor />} />
        <Route path="/blogs/pending" element={<Blogs view="pending" />} />
        <Route path="/blogs/published" element={<Blogs view="published" />} />
        <Route path="/blogs/drafts" element={<Blogs view="drafts" />} />
        <Route
          path="/blogs/scheduled"
          element={adminOnly(<Blogs view="scheduled" />)}
        />
        <Route path="/blogs/rejected" element={<Blogs view="rejected" />} />
        <Route
          path="/blogs/archived"
          element={adminOnly(<Blogs view="archived" />)}
        />
        <Route
          path="/blogs/categories"
          element={adminOnly(<BlogTaxonomy type="categories" />)}
        />
        <Route
          path="/blogs/tags"
          element={adminOnly(<BlogTaxonomy type="tags" />)}
        />
        <Route path="/blogs/analytics" element={<BlogAnalytics />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
