import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, RefreshCw, Save, Sparkles, Vote } from 'lucide-react';
import { useParams } from 'react-router-dom';
import {
  AMBIENCE_PREFERENCE_OPTIONS,
  CUISINE_OPTIONS,
  DIETARY_PREFERENCE_OPTIONS,
  DIETARY_STYLE_OPTIONS,
  DISLIKED_INGREDIENT_OPTIONS,
  FOOD_CATEGORY_OPTIONS,
  FOOD_RESTRICTION_OPTIONS,
  type DietaryStyle,
  type GroupPreferenceSummaryDto
} from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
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
import './GroupPreferencesPage.css';

export function GroupPreferencesPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const { user } = useAuth();
  const { setActiveGroupId } = useActiveGroup();
  const { notify } = useToast();

  const [summary, setSummary] = useState<GroupPreferenceSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form state for caller's own group preferences
  const [preferredCuisines, setPreferredCuisines] = useState<string[]>([]);
  const [dietaryStyle, setDietaryStyle] = useState<DietaryStyle>('omnivore');
  const [dietaryRestrictions, setDietaryRestrictions] = useState<string[]>([]);
  const [foodAllergies, setFoodAllergies] = useState<string[]>([]);
  const [maxIndividualBudget, setMaxIndividualBudget] = useState('');
  const [preferredFoodCategories, setPreferredFoodCategories] = useState<string[]>([]);
  const [dislikedIngredients, setDislikedIngredients] = useState<string[]>([]);
  const [ambiencePreferences, setAmbiencePreferences] = useState<string[]>([]);
  const [additionalNotes, setAdditionalNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const hydrateOwnForm = useCallback(
    (nextSummary: GroupPreferenceSummaryDto) => {
      const mine = nextSummary.memberPreferences.find((m) => m.userId === user?.id);
      if (!mine) return;
      setPreferredCuisines(mine.preferredCuisines);
      setDietaryStyle(mine.dietaryStyle);
      setDietaryRestrictions(mine.dietaryRestrictions);
      setFoodAllergies(mine.foodAllergies);
      setMaxIndividualBudget(
        mine.maxIndividualBudget !== null ? String(mine.maxIndividualBudget) : ''
      );
      setPreferredFoodCategories(mine.preferredFoodCategories);
      setDislikedIngredients(mine.dislikedIngredients);
      setAmbiencePreferences(mine.ambiencePreferences);
      setAdditionalNotes(mine.additionalNotes);
    },
    [user?.id]
  );

  const loadPreferences = useCallback(
    async (signal?: AbortSignal) => {
      if (!groupId) return;
      setLoading(true);
      setLoadError(null);
      setActiveGroupId(groupId);
      try {
        const res = await apiClient.squadAi.getPreferences(groupId, signal);
        setSummary(res.summary);
        hydrateOwnForm(res.summary);
      } catch (err) {
        if (signal?.aborted) return;
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load group preferences.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [groupId, hydrateOwnForm, setActiveGroupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPreferences(controller.signal);
    return () => controller.abort();
  }, [loadPreferences]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!groupId) return;
    setSaveError(null);
    setSavedSuccess(false);

    if (maxIndividualBudget.trim() !== '') {
      const parsed = Number(maxIndividualBudget);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setSaveError('Maximum individual budget must be a valid non-negative number.');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await apiClient.squadAi.updateMyPreferences(groupId, {
        preferredCuisines,
        dietaryStyle,
        dietaryRestrictions,
        foodAllergies,
        maxIndividualBudget:
          maxIndividualBudget.trim() === '' ? null : Number(maxIndividualBudget),
        preferredFoodCategories,
        dislikedIngredients,
        ambiencePreferences,
        additionalNotes: additionalNotes.trim()
      });
      setSummary(res.summary);
      setSavedSuccess(true);
      notify('Your group preferences have been saved for SquadAI.', 'success');
    } catch (err) {
      setSaveError(
        err instanceof ApiClientError ? err.message : 'Unable to save preferences.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="sc-prefs-page">
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading group preference workspace…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (loadError || !summary || !groupId) {
    return (
      <section className="sc-prefs-page">
        <Container narrow>
          <Button to={groupId ? `/groups/${groupId}` : '/groups'} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load group preferences">
              <p style={{ margin: '0 0 var(--space-3)' }}>
                {loadError ?? 'Preferences unavailable.'}
              </p>
              {groupId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadPreferences()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </Button>
              ) : null}
            </AlertBanner>
          </div>
        </Container>
      </section>
    );
  }

  const otherMembers = summary.memberPreferences.filter((m) => m.userId !== user?.id);

  return (
    <section className="sc-prefs-page" aria-labelledby="group-prefs-title">
      <Container narrow>
        <div className="sc-prefs-page__top">
          <Button to={`/groups/${groupId}`} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to {summary.groupName}
          </Button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={`/groups/${groupId}/ai`} variant="primary" size="sm">
              <Sparkles size={15} aria-hidden="true" />
              SquadAI Dashboard
            </Button>
            <Button to={`/groups/${groupId}/voting`} variant="secondary" size="sm">
              <Vote size={15} aria-hidden="true" />
              Group Voting
            </Button>
          </div>
        </div>

        <div className="sc-prefs-page__header">
          <Badge tone="sage">SquadAI • Member Preference Input</Badge>
          <h1 id="group-prefs-title" style={{ fontSize: 'var(--text-h2)' }}>
            My preferences for {summary.groupName}
          </h1>
          <p style={{ color: 'var(--text-secondary)', maxInlineSize: '60ch' }}>
            Allergies, strict dietary restrictions, and your maximum budget are enforced as hard
            constraints—SquadAI will never recommend an option that violates them.
          </p>
        </div>

        <form className="sc-prefs-form" onSubmit={handleSubmit} noValidate>
          {saveError ? <AlertBanner tone="error">{saveError}</AlertBanner> : null}
          {savedSuccess ? (
            <AlertBanner tone="success">
              Preferences saved. SquadAI group compatibility has been recalculated.
            </AlertBanner>
          ) : null}

          <Card elevated className="sc-prefs-card">
            <div>
              <Badge tone="coral">Hard Constraints</Badge>
              <h2 style={{ marginBlockStart: 'var(--space-2)' }}>
                Dietary Style, Allergies &amp; Budget Ceiling
              </h2>
            </div>

            <fieldset className="sc-diet-radio-group">
              <legend className="sc-diet-radio-group__legend">
                Vegetarian / Non-Vegetarian Dietary Style
              </legend>
              <div className="sc-diet-radio-grid">
                {DIETARY_STYLE_OPTIONS.map((option) => (
                  <label key={option.value} className="sc-diet-radio-option">
                    <input
                      type="radio"
                      name="dietaryStyle"
                      value={option.value}
                      checked={dietaryStyle === option.value}
                      onChange={() => setDietaryStyle(option.value)}
                    />
                    <span>
                      <span className="sc-diet-radio-option__title">{option.label}</span>
                      <span className="sc-diet-radio-option__desc">{option.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <TagSelector
              label="Food allergies (hard exclusion)"
              hint="Strictly excluded from every recommendation."
              options={FOOD_RESTRICTION_OPTIONS}
              selected={foodAllergies}
              onChange={setFoodAllergies}
              addPlaceholder="Add food allergy (e.g. Sesame, Mustard)..."
            />

            <TagSelector
              label="Strict dietary restrictions"
              hint="E.g. Halal, Kosher, Gluten-Free, Dairy-Free."
              options={DIETARY_PREFERENCE_OPTIONS.filter(
                (o) => !['Vegetarian', 'Vegan', 'Pescatarian'].includes(o)
              )}
              selected={dietaryRestrictions}
              onChange={setDietaryRestrictions}
              addPlaceholder="Add strict restriction..."
            />

            <FormField
              label="Maximum individual budget (per person)"
              name="maxIndividualBudget"
              type="number"
              min="0"
              step="1"
              inputMode="decimal"
              optionalText="Optional"
              placeholder={`Group cap is $${summary.hardConstraints.groupMaxBudgetPerPerson}`}
              value={maxIndividualBudget}
              onChange={(e) => setMaxIndividualBudget(e.target.value)}
              hint="If lower than the group cap, SquadAI tightens the group ceiling to keep you comfortable."
            />
          </Card>

          <Card elevated className="sc-prefs-card">
            <div>
              <Badge tone="amber">Soft Preferences</Badge>
              <h2 style={{ marginBlockStart: 'var(--space-2)' }}>
                Cravings, Food Categories &amp; Ambience
              </h2>
            </div>

            <TagSelector
              label="Preferred cuisines"
              options={CUISINE_OPTIONS}
              selected={preferredCuisines}
              onChange={setPreferredCuisines}
              addPlaceholder="Add cuisine..."
            />

            <TagSelector
              label="Preferred food categories"
              options={FOOD_CATEGORY_OPTIONS}
              selected={preferredFoodCategories}
              onChange={setPreferredFoodCategories}
              addPlaceholder="Add food category..."
            />

            <TagSelector
              label="Disliked ingredients"
              hint="SquadAI avoids or flags these as compromises."
              options={DISLIKED_INGREDIENT_OPTIONS}
              selected={dislikedIngredients}
              onChange={setDislikedIngredients}
              addPlaceholder="Add disliked ingredient..."
            />

            <TagSelector
              label="Ambience & convenience preferences"
              options={AMBIENCE_PREFERENCE_OPTIONS}
              selected={ambiencePreferences}
              onChange={setAmbiencePreferences}
              addPlaceholder="Add ambience preference..."
            />

            <FormField
              label="Additional preferences or notes"
              name="additionalNotes"
              multiline
              optionalText="Optional"
              placeholder="E.g. Prefer mild spice levels or easy shareable appetizers"
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
            />
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button type="submit" variant="primary" size="lg" disabled={saving}>
              <Save size={18} aria-hidden="true" />
              {saving ? 'Saving preferences…' : 'Save My Group Preferences'}
            </Button>
          </div>
        </form>

        {otherMembers.length > 0 ? (
          <div style={{ marginBlockStart: 'var(--space-10)' }}>
            <h2>Other Squad Members (Read-Only)</h2>
            <div className="sc-prefs-squad-list">
              {otherMembers.map((member) => (
                <Card key={member.userId} style={{ gap: 'var(--space-3)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                      <Avatar name={member.fullName} avatarUrl={member.avatarUrl} size="sm" />
                      <strong>{member.fullName}</strong>
                    </div>
                    <Badge tone="neutral">{member.dietaryStyle}</Badge>
                  </div>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                    Cuisines:{' '}
                    {member.preferredCuisines.length > 0
                      ? member.preferredCuisines.join(', ')
                      : 'Flexible'}
                  </p>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                    Allergies / Restrictions:{' '}
                    {[...member.foodAllergies, ...member.dietaryRestrictions].length > 0
                      ? [...member.foodAllergies, ...member.dietaryRestrictions].join(', ')
                      : 'None'}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        ) : null}
      </Container>
    </section>
  );
}
