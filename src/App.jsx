import { Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import ChangePassword from "./pages/ChangePassword";
import Profile from "./pages/Profile";
import Home from "./pages/Home";
import MyPerformance from "./pages/MyPerformance";
import Cabinet from "./pages/Cabinet";
import Polls from "./pages/Polls";
import WardenPresentations from "./pages/WardenPresentations";
import WardenTests from "./pages/WardenTests";
import WardenDiscipline from "./pages/WardenDiscipline";
import WardenCabinet from "./pages/WardenCabinet";
import WardenPolls from "./pages/WardenPolls";
import WardenNotifications from "./pages/WardenNotifications";
import AdminDashboard from "./pages/AdminDashboard";
import StudentDetail from "./pages/StudentDetail";
import AdminWeightage from "./pages/AdminWeightage";
import AdminAwards from "./pages/AdminAwards";
import AdminYears from "./pages/AdminYears";
import AdminPeople from "./pages/AdminPeople";

const student = ["student"];
const staff = ["warden", "admin"];
const reportingStaff = ["warden", "admin", "administration"];
const adminOnly = ["admin"];

// Lists every page (route). Each page is wrapped to check the role.
export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/change-password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />

        <Route path="/my-performance" element={<ProtectedRoute roles={student}><MyPerformance /></ProtectedRoute>} />
        <Route path="/cabinet" element={<ProtectedRoute roles={student}><Cabinet /></ProtectedRoute>} />
        <Route path="/polls" element={<ProtectedRoute roles={student}><Polls /></ProtectedRoute>} />

        <Route path="/admin-dashboard" element={<ProtectedRoute roles={reportingStaff}><AdminDashboard /></ProtectedRoute>} />
        <Route path="/students/:studentId" element={<ProtectedRoute roles={reportingStaff}><StudentDetail /></ProtectedRoute>} />
        <Route path="/warden/presentations" element={<ProtectedRoute roles={staff}><WardenPresentations /></ProtectedRoute>} />
        <Route path="/warden/tests" element={<ProtectedRoute roles={staff}><WardenTests /></ProtectedRoute>} />
        <Route path="/warden/discipline" element={<ProtectedRoute roles={staff}><WardenDiscipline /></ProtectedRoute>} />
        <Route path="/warden/cabinet" element={<ProtectedRoute roles={staff}><WardenCabinet /></ProtectedRoute>} />
        <Route path="/warden/polls" element={<ProtectedRoute roles={staff}><WardenPolls /></ProtectedRoute>} />
        <Route path="/warden/notifications" element={<ProtectedRoute roles={staff}><WardenNotifications /></ProtectedRoute>} />

        <Route path="/admin/weightage" element={<ProtectedRoute roles={adminOnly}><AdminWeightage /></ProtectedRoute>} />
        <Route path="/admin/awards" element={<ProtectedRoute roles={adminOnly}><AdminAwards /></ProtectedRoute>} />
        <Route path="/admin/years" element={<ProtectedRoute roles={adminOnly}><AdminYears /></ProtectedRoute>} />
        <Route path="/admin/people" element={<ProtectedRoute roles={adminOnly}><AdminPeople /></ProtectedRoute>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
