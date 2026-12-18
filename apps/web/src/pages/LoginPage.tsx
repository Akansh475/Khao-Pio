import { useState, type FormEvent } from 'react';
import { CheckCircle2, Eye, EyeOff, LogIn } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError } from '../services/apiClient';
import { getSafeRedirectTarget } from '../utils/navigation';
import { AlertBanner, Badge, Button, Card, Container, FormField } from '../components/ui';
import './AuthPages.css';

interface LoginErrors {
  email?: string;
  password?: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<LoginErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const searchParams = new URLSearchParams(location.search);
  const redirectTarget = searchParams.get('redirect');
  const safeRedirect = getSafeRedirectTarget(location.search, '/groups');

  const validate = (): LoginErrors => {
    const errors: LoginErrors = {};
    if (!email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Password is required.';
    }
    return errors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      notify(`Welcome back, ${user.profile.fullName.split(' ')[0]}!`, 'success');
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="sc-auth-section" aria-labelledby="login-title">
      <Container>
        <div className="sc-auth-layout">
          <div className="sc-auth-intro">
            <Badge tone="cobalt">SquadChoice Account</Badge>
            <h1 id="login-title">Welcome back to the table</h1>
            <p className="sc-auth-intro__lead">
              Sign in to manage your dining preferences, host squads, or join a group using an
              invitation code.
            </p>
            <ul className="sc-auth-highlights">
              <li className="sc-auth-highlights__item">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Persistent session across browser refreshes</span>
              </li>
              <li className="sc-auth-highlights__item">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Sync your budget, dietary profile &amp; restrictions</span>
              </li>
              <li className="sc-auth-highlights__item">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Coordinate squads with role-based permissions</span>
              </li>
            </ul>
          </div>

          <Card elevated className="sc-auth-card">
            <div>
              <h2>Sign in</h2>
              <p className="sc-auth-card__subtitle">
                Enter your email and password to access your SquadChoice workspace.
              </p>
            </div>

            {formError ? <AlertBanner tone="error">{formError}</AlertBanner> : null}

            <form className="sc-auth-form" onSubmit={handleSubmit} noValidate>
              <FormField
                label="Email address"
                name="email"
                type="email"
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="alex@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={fieldErrors.email}
                required
              />

              <FormField
                label="Password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                required
                suffixAction={
                  <button
                    type="button"
                    className="sc-auth-eye-btn"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? (
                      <EyeOff size={16} aria-hidden="true" />
                    ) : (
                      <Eye size={16} aria-hidden="true" />
                    )}
                  </button>
                }
              />

              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                <LogIn size={18} aria-hidden="true" />
                {submitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>

            <div className="sc-auth-footer">
              <span>New to SquadChoice?</span>
              <Link
                to={
                  redirectTarget
                    ? `/register?redirect=${encodeURIComponent(redirectTarget)}`
                    : '/register'
                }
                className="sc-auth-link"
              >
                Create an account
              </Link>
            </div>
          </Card>
        </div>
      </Container>
    </section>
  );
}
