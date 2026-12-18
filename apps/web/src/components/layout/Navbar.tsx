import { useId, useState } from 'react';
import { LogOut, Menu, Users, UtensilsCrossed, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { PRODUCT_IDENTITY, SQUAD_MODULES } from '@squadchoice/shared';
import { useAuth } from '../../context/AuthContext';
import { useActiveGroup } from '../../context/GroupContext';
import { useToast } from '../../context/ToastContext';
import { Avatar, Badge, Button, Container, ThemeToggle } from '../ui';
import './Navbar.css';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileMenuId = useId();
  const { user, status, logout } = useAuth();
  const { activeGroup } = useActiveGroup();
  const { notify } = useToast();
  const navigate = useNavigate();

  const closeMenu = () => setMobileOpen(false);

  const handleLogout = async () => {
    await logout();
    closeMenu();
    notify('You have been signed out.', 'info');
    navigate('/');
  };

  return (
    <header className="sc-navbar">
      <Container>
        <div className="sc-navbar__inner">
          <Link to="/" className="sc-navbar__brand" onClick={closeMenu}>
            <span className="sc-navbar__logo-mark" aria-hidden="true">
              <UtensilsCrossed size={18} />
            </span>
            <span>{PRODUCT_IDENTITY.name}</span>
          </Link>

          <nav className="sc-navbar__desktop-nav" aria-label="Primary">
            <NavLink to="/" end className="sc-navbar__link">
              Overview
            </NavLink>
            {status === 'authenticated' ? (
              <NavLink to="/groups" className="sc-navbar__link">
                <Users size={15} aria-hidden="true" />
                Groups
              </NavLink>
            ) : null}
            {status === 'authenticated' && activeGroup ? (
              <NavLink
                to={`/groups/${activeGroup.id}`}
                className="sc-navbar__link"
                aria-label={`Active squad: ${activeGroup.name}`}
              >
                <Badge tone="sage">{activeGroup.name}</Badge>
              </NavLink>
            ) : null}
            {SQUAD_MODULES.map((mod) => (
              <NavLink key={mod.id} to={mod.route} className="sc-navbar__link">
                {mod.name}
              </NavLink>
            ))}
          </nav>

          <div className="sc-navbar__actions">
            <ThemeToggle />

            <div className="sc-navbar__auth-desktop">
              {status === 'authenticated' && user ? (
                <>
                  <Link to="/profile" className="sc-navbar__user-pill">
                    <Avatar
                      name={user.profile.fullName}
                      avatarUrl={user.profile.avatarUrl}
                      size="sm"
                    />
                    <span>{user.profile.fullName.split(' ')[0]}</span>
                  </Link>
                  <Button variant="ghost" size="sm" onClick={handleLogout}>
                    <LogOut size={15} aria-hidden="true" />
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <Button to="/login" size="sm" variant="ghost">
                    Sign in
                  </Button>
                  <Button to="/register" size="sm" variant="primary">
                    Get started
                  </Button>
                </>
              )}
            </div>

            <button
              type="button"
              className="sc-navbar__menu-toggle"
              aria-expanded={mobileOpen}
              aria-controls={mobileMenuId}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </Container>

      {mobileOpen ? (
        <div id={mobileMenuId} className="sc-navbar__mobile-panel">
          <Container>
            <nav aria-label="Mobile Primary">
              <ul className="sc-navbar__mobile-list">
                <li>
                  <NavLink to="/" end className="sc-navbar__mobile-link" onClick={closeMenu}>
                    <span>Overview</span>
                  </NavLink>
                </li>
                {status === 'authenticated' ? (
                  <>
                    <li>
                      <NavLink to="/groups" className="sc-navbar__mobile-link" onClick={closeMenu}>
                        <span>Groups</span>
                      </NavLink>
                    </li>
                    {activeGroup ? (
                      <li>
                        <NavLink
                          to={`/groups/${activeGroup.id}`}
                          className="sc-navbar__mobile-link"
                          onClick={closeMenu}
                        >
                          <span>Active: {activeGroup.name}</span>
                        </NavLink>
                      </li>
                    ) : null}
                    <li>
                      <NavLink to="/profile" className="sc-navbar__mobile-link" onClick={closeMenu}>
                        <span>My Profile</span>
                      </NavLink>
                    </li>
                  </>
                ) : null}
                {SQUAD_MODULES.map((mod) => (
                  <li key={mod.id}>
                    <NavLink
                      to={mod.route}
                      className="sc-navbar__mobile-link"
                      onClick={closeMenu}
                    >
                      <span>{mod.name}</span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {mod.summary}
                      </span>
                    </NavLink>
                  </li>
                ))}
              </ul>

              <div className="sc-navbar__mobile-auth">
                {status === 'authenticated' && user ? (
                  <Button variant="secondary" size="sm" onClick={handleLogout}>
                    <LogOut size={15} aria-hidden="true" />
                    Sign out ({user.profile.fullName})
                  </Button>
                ) : (
                  <>
                    <Button to="/login" variant="secondary" size="sm" onClick={closeMenu}>
                      Sign in
                    </Button>
                    <Button to="/register" variant="primary" size="sm" onClick={closeMenu}>
                      Create account
                    </Button>
                  </>
                )}
              </div>
            </nav>
          </Container>
        </div>
      ) : null}
    </header>
  );
}
