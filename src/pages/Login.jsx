import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ErrorMessage from "../components/ErrorMessage";

// Login page: ERP number / username + password. No sign-up, no forgot-password email.
export default function Login() {
  const { profile, loading, notice, signIn } = useAuth();
  const location = useLocation();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!loading && profile) {
    const destination = location.state?.from;
    const redirectTo = profile.must_change_password
      ? "/change-password"
      : destination
        ? { pathname: destination.pathname, search: destination.search, hash: destination.hash }
        : "/";
    return <Navigate to={redirectTo} replace />;
  }

  // Sends the login request and shows a friendly error if it fails.
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(loginId, password);
    } catch (err) {
      console.error("Login failed:", err);
      if (String(err.message).toLowerCase().includes("invalid login")) {
        setError("Wrong ERP number / username or password.");
      } else {
        setError("Could not log in: " + err.message);
      }
    }
    setBusy(false);
  }

  return (
    <div className="login-wrap">
      <div className="login-side">
        <img className="login-logo" src="/assets/Meezan%20logo.jpg" alt="Meezan Hostel Karachi logo" />
        <h1>Meezan Hostel Karachi</h1>
        <p>Welcome to Meezan Hostel Karachi student portal</p>
      </div>
      <form className="login-form" onSubmit={handleSubmit}>
        <h2>Log in</h2>
        <div className="form-stack">
          <label>
            Student ID / username
            <input value={loginId} onChange={(e) => setLoginId(e.target.value)} autoComplete="username" required />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          <ErrorMessage message={error || notice} />
          <button className="btn" type="submit" disabled={busy}>{busy ? "Logging in..." : "Log in"}</button>
          <p className="muted">Forgot your password? Contact the warden.</p>
        </div>
      </form>
    </div>
  );
}
