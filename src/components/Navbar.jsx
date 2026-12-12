import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";

const studentLinks = [
  ["/", "Home"],
  ["/my-performance", "My performance"],
  ["/cabinet", "Cabinet"],
  ["/polls", "Polls"],
];
const wardenLinks = [
  ["/", "Home"],
  ["/admin-dashboard", "Dashboard"],
  ["/warden/presentations", "Presentations"],
  ["/warden/tests", "Tests"],
  ["/warden/discipline", "Discipline"],
  ["/warden/cabinet", "Cabinet"],
  ["/warden/polls", "Polls"],
  ["/warden/notifications", "Events"],
];
const administrationLinks = [
  ["/", "Home"],
  ["/admin-dashboard", "Student results"],
];
const adminExtraLinks = [
  ["/admin/weightage", "Weightage"],
  ["/admin/awards", "Awards"],
  ["/admin/years", "Years"],
  ["/admin/people", "People"],
];

// Top bar with links for the current role. Hidden when nobody is logged in.
export default function Navbar() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // Closes the mobile menu after navigation.
  function closeMenu() {
    setMenuOpen(false);
  }

  // Closes the mobile menu whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  if (!profile) return null;

  let links = studentLinks;
  if (profile.role === "warden") links = wardenLinks;
  if (profile.role === "admin") links = [...wardenLinks, ...adminExtraLinks];
  if (profile.role === "administration") links = administrationLinks;

  // Logs out and goes to the login page.
  async function handleLogout() {
    closeMenu();
    await signOut();
    navigate("/login");
  }

  return (
    <header className="navbar">
      <div className="navbar-top">
        <NavLink className="brand" to="/" onClick={closeMenu}>
          <img className="brand-logo" src="/assets/Meezan%20logo.jpg" alt="" />
          <span>Meezan Hostel Karachi</span>
        </NavLink>
        <button
          className="nav-toggle"
          type="button"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>
      <nav className={`nav-links${menuOpen ? " open" : ""}`}>
        {links.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === "/"} onClick={closeMenu}>{label}</NavLink>
        ))}
      </nav>
      <div className={`nav-user${menuOpen ? " open" : ""}`}>
        <NavLink to="/change-password" onClick={closeMenu}>Change password</NavLink>
        <NavLink className="nav-profile" to="/profile" onClick={closeMenu}>
          {profile.avatar_url ? (
            <img className="nav-avatar" src={profile.avatar_url} alt="" />
          ) : (
            <span className="nav-avatar nav-initials">{String(profile.full_name || "?").charAt(0).toUpperCase()}</span>
          )}
          <span>{profile.full_name}</span>
        </NavLink>
        <button className="btn small" onClick={handleLogout}>Log out</button>
      </div>
    </header>
  );
}
