import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Loading from "./Loading";

// Wraps a page. Sends logged-out users to /login, forces the password change,
// and blocks roles that are not in the "roles" list (leave it out to allow everyone).
export default function ProtectedRoute({ roles, children }) {
  const { profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="page"><Loading /></div>;
  if (!profile) return <Navigate to="/login" replace state={{ from: location }} />;
  if (profile.must_change_password && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }
  if (roles && !roles.includes(profile.role)) {
    return (
      <div className="page">
        <div className="notice error">You do not have permission to open this page.</div>
      </div>
    );
  }
  return children;
}
