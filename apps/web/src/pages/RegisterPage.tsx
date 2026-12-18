import { useState, type FormEvent } from 'react';
import { CheckCircle2, Eye, EyeOff, UserPlus } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CUISINE_OPTIONS,
  DIETARY_PREFERENCE_OPTIONS
} from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError } from '../services/apiClient';
import { getSafeRedirectTarget } from '../utils/navigation';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Container,
  FormField,
  TagSelector
} from '../components/ui';
import './AuthPages.css';

interface RegisterErrors {
  fullName?: string;
  email?: string;
  password?: string;
  foodBudget?: string;
}

export function RegisterPage() {
  const { register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [foodBudget, setFoodBudget] = useState('');
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>([]);
  const [favouriteCuisines, setFavouriteCuisines] = useState<string[]>([]);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const searchParams = new URLSearchParams(location.search);
  const redirectTarget = searchParams.get('redirect');
  const safeRedirect = getSafeRedirectTarget(location.search, '/groups');

  const validate = (): RegisterErrors => {
    const errors: RegisterErrors = {};
    if (fullName.trim().length < 2) {
      errors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    } else if (!(/[A-Za-z]/.test(password) && /\d/.test(password))) {
      errors.password = 'Password must include at least one letter and one number.';
    }
    if (foodBudget.trim() !== '') {
      const parsed = Number(foodBudget);
      if (!Number.isFinite(parsed) || parsed < 0) {
        errors.foodBudget = 'Food budget must be a non-negative number.';
      }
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
      const user = await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        foodBudget: foodBudget.trim() === '' ? null : Number(foodBudget),
        dietaryPreferences,
        favouriteCuisines
      });
      notify(`Welcome to SquadChoice, ${user.profile.fullName.split(' ')[0]}!`, 'success');
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('Unable to create your account right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="sc-auth-section" aria-labelledby="register-title">
      <Container>
        <div className="sc-auth-layout">
          <div className="sc-auth-intro">
            <Badge tone="cobalt">Join SquadChoice</Badge>
            <h1 id="register-title">Set your preferences once, decide faster together</h1>
            <p className="sc-auth-intro__lead">
              Create your account to build your food profile, start new dining groups as a host, or
              join friends with an invite link.
            </p>
            <ul className="sc-auth-highlights">
              <li className="sc-auth-highlights__item">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Secure password hashing &amp; HttpOnly session cookies</span>
              </li>
              <li className="sc-auth-highlights__item">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Share dietary preferences &amp; restrictions automatically with your squad</span>
              </li>
              <li className="sc-auth-highlights__item">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Update your budget, avatar &amp; tastes anytime in Profile</span>
              </li>
            </ul>
          </div>

          <Card elevated className="sc-auth-card">
            <div>
              <h2>Create account</h2>
              <p className="sc-auth-card__subtitle">
                Start with your essentials—you can refine restrictions and avatars anytime.
              </p>
            </div>

            {formError ? <AlertBanner tone="error">{formError}</AlertBanner> : null}

            <form className="sc-auth-form" onSubmit={handleSubmit} noValidate>
              <div className="sc-auth-form__row">
                <FormField
                  label="Full name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  error={fieldErrors.fullName}
                  required
                />

                <FormField
                  label="Personal food budget"
                  name="foodBudget"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="decimal"
                  optionalText="Optional"
                  placeholder="25"
                  value={foodBudget}
                  onChange={(e) => setFoodBudget(e.target.value)}
                  error={fieldErrors.foodBudget}
                />
              </div>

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
                name="new-password"
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                hint="Minimum 8 characters, including at least one letter and one number."
                placeholder="Create a strong password"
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

              <TagSelector
                label="Dietary preferences (optional)"
                options={DIETARY_PREFERENCE_OPTIONS.slice(0, 6)}
                selected={dietaryPreferences}
                onChange={setDietaryPreferences}
                addPlaceholder="Add another preference..."
              />

              <TagSelector
                label="Favourite cuisines (optional)"
                options={CUISINE_OPTIONS.slice(0, 6)}
                selected={favouriteCuisines}
                onChange={setFavouriteCuisines}
                addPlaceholder="Add another cuisine..."
              />

              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                <UserPlus size={18} aria-hidden="true" />
                {submitting ? 'Creating account…' : 'Create account'}
              </Button>
            </form>

            <div className="sc-auth-footer">
              <span>Already have an account?</span>
              <Link
                to={
                  redirectTarget
                    ? `/login?redirect=${encodeURIComponent(redirectTarget)}`
                    : '/login'
                }
                className="sc-auth-link"
              >
                Sign in
              </Link>
            </div>
          </Card>
        </div>
      </Container>
    </section>
  );
}
