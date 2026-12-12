import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getStudentBasic } from "../api/performance";
import PerformanceView from "../components/PerformanceView";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

// Warden/admin page: detailed performance of one student (opened from the dashboard).
export default function StudentDetail() {
  const { studentId } = useParams();
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Loads the student's name, roll no, room and batch.
  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        setStudent(await getStudentBasic(Number(studentId)));
      } catch (err) {
        console.error("Load student failed:", err);
        setError("Could not load the student: " + err.message);
      }
      setLoading(false);
    }
    load();
  }, [studentId]);

  return (
    <div className="page">
      <p><Link to="/admin-dashboard">Back to dashboard</Link></p>
      <ErrorMessage message={error} />
      {loading && <Loading />}
      {student && (
        <>
          <h1>{student.users.full_name}</h1>
          <p className="muted">Roll no {student.roll_no}, room {student.room_no || "N/A"}, batch {student.batch || "N/A"}</p>
          <PerformanceView studentId={student.id} />
        </>
      )}
    </div>
  );
}
