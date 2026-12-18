import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, SQUAD_MODULES } from '@squadchoice/shared';
import { Container } from '../ui';
import './Footer.css';

export function Footer() {
  return (
    <footer className="sc-footer">
      <Container>
        <div className="sc-footer__grid">
          <div className="sc-footer__brand-col">
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-lg)' }}>
              {PRODUCT_IDENTITY.name}
            </strong>
            <p className="sc-footer__tagline">{PRODUCT_IDENTITY.tagline}</p>
            <p className="sc-footer__tagline">{PRODUCT_IDENTITY.description}</p>
          </div>

          <div className="sc-footer__links-group">
            <h2 className="sc-footer__heading">Core Pillars</h2>
            <ul className="sc-footer__list">
              {SQUAD_MODULES.map((mod) => (
                <li key={mod.id}>
                  <Link to={mod.route} className="sc-footer__link">
                    {mod.name} — {mod.summary}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="sc-footer__links-group">
            <h2 className="sc-footer__heading">Platform</h2>
            <ul className="sc-footer__list">
              <li>
                <Link to="/" className="sc-footer__link">
                  Landing Overview
                </Link>
              </li>
              <li>
                <Link to="/groups" className="sc-footer__link">
                  Group Workspace
                </Link>
              </li>
              <li>
                <Link to="/profile" className="sc-footer__link">
                  Dining Profile
                </Link>
              </li>
              <li>
                <Link to="/#workflow" className="sc-footer__link">
                  How SquadChoice Works
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="sc-footer__bottom">
          <span>© {new Date().getFullYear()} {PRODUCT_IDENTITY.name}. Built from scratch.</span>
          <span>Collaborative dining, shared ordering &amp; transparent bill splits</span>
        </div>
      </Container>
    </footer>
  );
}
