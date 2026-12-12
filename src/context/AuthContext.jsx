import { createContext, useContext, useEffect, useState } from "react";
import * as authApi from "../api/auth";

const AuthContext = createContext(null);

// Lets any component read the logged-in user: const { profile } = useAuth();
export function useAuth() {
  return useContext(AuthContext);
}

// Picks the main role from the list of roles (admin > administration > warden > student).
function pickRole(roles) {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("administration")) return "administration";
  if (roles.includes("warden")) return "warden";
  return "student";
}

// Holds the logged-in user's profile for the whole app.
export function AuthProvider({ children }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  // Checks the profile is allowed in. If not, signs out and returns false.
  async function acceptProfile(p) {
    const ok = p && Array.isArray(p.roles) && p.roles.length > 0 && p.is_active;
    if (!ok) {
      await authApi.signOut();
      setProfile(null);
      setNotice("Your account is not active. Contact the warden.");
      return false;
    }
    setProfile({ ...p, role: pickRole(p.roles) });
    setNotice("");
    return true;
  }

  // On first load, restore the session if there is one.
  useEffect(() => {
    async function start() {
      try {
        const session = await authApi.getSession();
        if (session) {
          const p = await authApi.getMyProfile();
          await acceptProfile(p);
        }
      } catch (err) {
        console.error("Could not restore session:", err);
        setNotice("Could not load your account: " + err.message);
      }
      setLoading(false);
    }
    start();
  }, []);

  // Logs in. Returns true when the user may enter the site.
  async function signIn(loginId, password) {
    await authApi.signIn(loginId, password);
    const p = await authApi.getMyProfile();
    return await acceptProfile(p);
  }

  // Logs out and clears the profile.
  async function signOut() {
    await authApi.signOut();
    setProfile(null);
  }

  // Reloads the profile (used after the password is changed).
  async function refreshProfile() {
    const p = await authApi.getMyProfile();
    await acceptProfile(p);
  }

  const value = { profile, loading, notice, signIn, signOut, refreshProfile };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
