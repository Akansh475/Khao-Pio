import { useEffect, useState, type FormEvent } from 'react';
import { Check, Save, Users } from 'lucide-react';
import {
  AVATAR_PRESETS,
  CUISINE_OPTIONS,
  DIETARY_PREFERENCE_OPTIONS,
  FOOD_RESTRICTION_OPTIONS
} from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  Card,
  Container,
  FormField,
  TagSelector
} from '../components/ui';
import './ProfilePage.css';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const { notify } = useToast();

  const [fullName, setFullName] = useState(user?.profile.fullName ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.profile.avatarUrl ?? 'preset:coral');
  const [customAvatarUrl, setCustomAvatarUrl] = useState(
    user?.profile.avatarUrl && !user.profile.avatarUrl.startsWith('preset:')
      ? user.profile.avatarUrl
      : ''
  );
  const [foodBudget, setFoodBudget] = useState(
    user?.profile.foodBudget !== null && user?.profile.foodBudget !== undefined
      ? String(user.profile.foodBudget)
      : ''
  );
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>(
    user?.profile.dietaryPreferences ?? []
  );
  const [favouriteCuisines, setFavouriteCuisines] = useState<string[]>(
    user?.profile.favouriteCuisines ?? []
  );
  const [foodRestrictions, setFoodRestrictions] = useState<string[]>(
    user?.profile.foodRestrictions ?? []
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(user.profile.fullName);
    setAvatarUrl(user.profile.avatarUrl ?? 'preset:coral');
    setCustomAvatarUrl(
      user.profile.avatarUrl && !user.profile.avatarUrl.startsWith('preset:')
        ? user.profile.avatarUrl
        : ''
    );
    setFoodBudget(
      user.profile.foodBudget !== null ? String(user.profile.foodBudget) : ''
    );
    setDietaryPreferences(user.profile.dietaryPreferences);
    setFavouriteCuisines(user.profile.favouriteCuisines);
    setFoodRestrictions(user.profile.foodRestrictions);
  }, [user]);

  if (!user) return null;

  const effectiveAvatar = customAvatarUrl.trim() || avatarUrl;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSavedNotice(false);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    if (foodBudget.trim() !== '') {
      const parsed = Number(foodBudget);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError('Food budget must be a valid non-negative number.');
        return;
      }
    }

    if (customAvatarUrl.trim() !== '' && !/^https?:\/\/.+/i.test(customAvatarUrl.trim())) {
      setError('Custom avatar URL must begin with http:// or https://.');
      return;
    }

    setSaving(true);
    try {
      const session = await apiClient.users.updateMe({
        fullName: fullName.trim(),
        avatarUrl: effectiveAvatar || null,
        foodBudget: foodBudget.trim() === '' ? null : Number(foodBudget),
        dietaryPreferences,
        favouriteCuisines,
        foodRestrictions
      });
      setUser(session.user);
      setSavedNotice(true);
      notify('Your food profile has been updated.', 'success');
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to update profile. Please try again.';
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="sc-profile-page" aria-labelledby="profile-title">
      <Container narrow>
        <div className="sc-profile-header">
          <div className="sc-profile-summary">
            <Avatar name={fullName || user.profile.fullName} avatarUrl={effectiveAvatar} size="xl" />
            <div>
              <Badge tone="coral">Dining Profile</Badge>
              <h1 id="profile-title" style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-2)' }}>
                {user.profile.fullName}
              </h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                {user.email}
              </p>
            </div>
          </div>

          <Button to="/groups" variant="secondary" size="sm">
            <Users size={16} aria-hidden="true" />
            My Groups
          </Button>
        </div>

        <form className="sc-profile-form" onSubmit={handleSubmit} noValidate>
          {error ? <AlertBanner tone="error">{error}</AlertBanner> : null}
          {savedNotice ? (
            <AlertBanner tone="success">
              Profile saved. Your updated preferences are now visible across your groups.
            </AlertBanner>
          ) : null}

          <Card elevated className="sc-profile-grid">
            <h2>Identity &amp; Budget</h2>

            <div className="sc-profile-row">
              <FormField
                label="Full name"
                name="fullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />

              <FormField
                label="Email address"
                name="email"
                type="email"
                value={user.email}
                disabled
                hint="Your account sign-in email."
              />
            </div>

            <div className="sc-profile-row">
              <FormField
                label="Individual food budget (per meal)"
                name="foodBudget"
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                optionalText="Optional"
                placeholder="e.g. 25"
                value={foodBudget}
                onChange={(e) => setFoodBudget(e.target.value)}
                hint="Helps your squad align on price range."
              />

              <FormField
                label="Custom avatar image URL"
                name="customAvatarUrl"
                type="url"
                optionalText="Optional"
                placeholder="https://example.com/avatar.jpg"
                value={customAvatarUrl}
                onChange={(e) => setCustomAvatarUrl(e.target.value)}
                hint="Leave blank to use a SquadChoice color badge below."
              />
            </div>

            <div>
              <span
                style={{
                  display: 'block',
                  fontSize: 'var(--text-sm)',
                  fontWeight: 600,
                  marginBlockEnd: 'var(--space-2)'
                }}
              >
                Avatar color badge
              </span>
              <div className="sc-avatar-picker">
                {AVATAR_PRESETS.map((preset) => {
                  const isActive = !customAvatarUrl.trim() && avatarUrl === preset.initialsBg;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`sc-avatar-swatch ${isActive ? 'sc-avatar-swatch--active' : ''}`.trim()}
                      style={{ backgroundColor: preset.color }}
                      aria-label={`Select ${preset.label} avatar`}
                      aria-pressed={isActive}
                      onClick={() => {
                        setCustomAvatarUrl('');
                        setAvatarUrl(preset.initialsBg);
                      }}
                    >
                      {isActive ? <Check size={16} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          <Card elevated className="sc-profile-grid">
            <h2>Food Preferences &amp; Restrictions</h2>

            <TagSelector
              label="Dietary preferences"
              hint="Select how you prefer to eat so groups can accommodate everyone."
              options={DIETARY_PREFERENCE_OPTIONS}
              selected={dietaryPreferences}
              onChange={setDietaryPreferences}
              addPlaceholder="Add custom dietary preference..."
            />

            <TagSelector
              label="Favourite cuisines"
              hint="Pick cuisines you enjoy most."
              options={CUISINE_OPTIONS}
              selected={favouriteCuisines}
              onChange={setFavouriteCuisines}
              addPlaceholder="Add another cuisine..."
            />

            <TagSelector
              label="Food restrictions & allergies"
              hint="Clearly flag allergies or ingredients you strictly avoid."
              options={FOOD_RESTRICTION_OPTIONS}
              selected={foodRestrictions}
              onChange={setFoodRestrictions}
              addPlaceholder="Add allergy or restriction..."
            />
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
            <Button type="submit" variant="primary" size="lg" disabled={saving}>
              <Save size={18} aria-hidden="true" />
              {saving ? 'Saving profile…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Container>
    </section>
  );
}
