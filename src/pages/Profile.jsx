import { useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { updateMyAvatar } from "../api/auth";
import ErrorMessage from "../components/ErrorMessage";

// Shows a friendly fallback when a user has no profile picture.
function initials(name) {
  return String(name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

// Displays the logged-in user's account details and profile picture controls.
export default function Profile() {
  const { profile, refreshProfile } = useAuth();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Uploads a selected profile picture and refreshes the account details.
  async function handlePictureChange(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await updateMyAvatar(file, profile.user_id);
      await refreshProfile();
      setMessage("Profile picture updated.");
    } catch (err) {
      console.error("Could not update profile picture:", err);
      setError("Could not update profile picture: " + err.message);
    }
    setBusy(false);
  }

  const isStudent = Boolean(profile.student_id);
  const isReadOnlyAdministration = profile.role === "administration";
  const avatar = profile.avatar_url ? (
    <img className="profile-avatar" src={profile.avatar_url} alt={`${profile.full_name} profile`} />
  ) : (
    <div className="profile-avatar profile-initials">{initials(profile.full_name)}</div>
  );

  return (
    <div className="page">
      <div className="profile-heading">
        <div>{avatar}</div>
        <div>
          <p className="eyebrow">Account profile</p>
          <h1>{profile.full_name}</h1>
          <p className="muted">{profile.role === "student" ? "Student" : profile.role}</p>
        </div>
      </div>

      <div className="card profile-card">
        <h2>Profile picture</h2>
        {isReadOnlyAdministration ? (
          <p className="muted">Profile pictures are read-only for this role.</p>
        ) : (
          <>
            <p className="muted">Use a clear image up to 2 MB.</p>
            <input ref={inputRef} type="file" accept="image/*" onChange={handlePictureChange} hidden />
            <button className="btn" type="button" onClick={() => inputRef.current.click()} disabled={busy}>
              {busy ? "Uploading..." : profile.avatar_url ? "Change picture" : "Add picture"}
            </button>
          </>
        )}
        <ErrorMessage message={error} />
        {message && <div className="notice ok">{message}</div>}
      </div>

      <div className="card">
        <h2>Account details</h2>
        <div className="profile-details">
          <div><span className="muted">Name</span><strong>{profile.full_name || "Not available"}</strong></div>
          <div><span className="muted">Login ID</span><strong>{profile.login_id || "Not available"}</strong></div>
          <div><span className="muted">Role</span><strong>{profile.role}</strong></div>
          {isStudent && <div><span className="muted">ERP number</span><strong>{profile.roll_no || "Not available"}</strong></div>}
          {isStudent && <div><span className="muted">Room</span><strong>{profile.room_no || "Not assigned"}</strong></div>}
          {isStudent && <div><span className="muted">Batch</span><strong>{profile.batch || "Not assigned"}</strong></div>}
          {isStudent && <div><span className="muted">Year</span><strong>{profile.year_level || "Not assigned"}</strong></div>}
          {isStudent && <div><span className="muted">Study group</span><strong>{profile.study_group_name || "Not assigned"}</strong></div>}
          {profile.phone && <div><span className="muted">Phone</span><strong>{profile.phone}</strong></div>}
        </div>
      </div>
    </div>
  );
}
