import { useAuth } from "../context/AuthContext";
import PerformanceView from "../components/PerformanceView";

// Student page: my own results for the chosen academic year.
export default function MyPerformance() {
  const { profile } = useAuth();
  return (
    <div className="page">
      <h1>My performance</h1>
      {profile.student_id ? <PerformanceView studentId={profile.student_id} /> : <p className="muted">No student profile found.</p>}
    </div>
  );
}
