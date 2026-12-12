import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { changePassword } from "../api/auth";
import ErrorMessage from "../components/ErrorMessage";

// Lets the user set a new password. Forced on first login.
export default function ChangePassword() {
  const { profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Checks the two passwords, saves the new one, then goes to the home page.
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("The password must have at least 8 characters.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    try {
      await changePassword(password);
      await refreshProfile();
      navigate("/");
    } catch (err) {
      console.error("Change password failed:", err);
      setError("Could not change the password: " + err.message);
    }
    setBusy(false);
  }

  return (
    <div className="page">
      <h1>Change password</h1>
      {profile.must_change_password && (
        <p className="muted">This is your first login. Choose a new password to continue.</p>
      )}
      <form className="form-stack" onSubmit={handleSubmit}>
        <label>
          New password (at least 8 characters)
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
        </label>
        <label>
          Confirm new password
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </label>
        <ErrorMessage message={error} />
        <button className="btn" type="submit" disabled={busy}>{busy ? "Saving..." : "Save password"}</button>
      </form>
    </div>
  );
}
