import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, CalendarPlus, RefreshCw } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { GroupDetailDto, GroupSummaryDto } from '@squadchoice/shared';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Container,
  FormField
} from '../components/ui';
import './SquadDinePages.css';

export function CreateDiningPlanPage() {
  const { groupId: routeGroupId } = useParams<{ groupId: string }>();
  const [searchParams] = useSearchParams();
  const initialCuisine = searchParams.get('cuisine') ?? '';
  const initialBudgetParam = searchParams.get('budget') ?? '';
  const recTitle = searchParams.get('recTitle') ?? '';
  const recSessionId = searchParams.get('recSessionId') ?? '';

  const navigate = useNavigate();
  const { activeGroupId, setActiveGroupId } = useActiveGroup();
  const { notify } = useToast();
  const groupSelectId = useId();
  const areaListId = useId();
  const errorSummaryRef = useRef<HTMLDivElement | null>(null);

  const [groups, setGroups] = useState<GroupSummaryDto[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState(routeGroupId ?? '');
  const [groupDetail, setGroupDetail] = useState<GroupDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const defaultDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [title, setTitle] = useState(() =>
    recTitle ? `${recTitle.slice(0, 60)} Plan` : ''
  );
  const [diningDate, setDiningDate] = useState(defaultDate);
  const [preferredTime, setPreferredTime] = useState('19:30');
  const [locationArea, setLocationArea] = useState('Downtown');
  const [partySize, setPartySize] = useState('4');
  const [maxBudgetPerPerson, setMaxBudgetPerPerson] = useState(() => {
    const parsed = Number(initialBudgetParam);
    return Number.isFinite(parsed) && parsed >= 1 ? String(parsed) : '25';
  });
  const [maxDistanceKm, setMaxDistanceKm] = useState('5');
  const [occasion, setOccasion] = useState(() =>
    initialCuisine ? `SquadAI ${initialCuisine} Pick` : ''
  );
  const [additionalRequirements, setAdditionalRequirements] = useState(() =>
    recTitle
      ? `Seeded from SquadAI recommendation: ${recTitle}${initialCuisine ? ` (${initialCuisine})` : ''}`
      : ''
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      try {
        const listRes = await apiClient.groups.list(signal);
        const groupList = Array.isArray(listRes?.groups) ? listRes.groups : [];
        setGroups(groupList);
        const targetId =
          routeGroupId ??
          (activeGroupId && groupList.some((g) => g.id === activeGroupId)
            ? activeGroupId
            : undefined) ??
          groupList.find((g) => g.role === 'HOST')?.id ??
          groupList[0]?.id ??
          '';
        setSelectedGroupId(targetId);

        if (targetId) {
          setActiveGroupId(targetId);
          const detailRes = await apiClient.groups.getDetail(targetId, signal);
          setGroupDetail(detailRes.group);
          setPartySize(String(Math.max(1, detailRes.group.memberCount)));
          const parsedBudgetParam = Number(initialBudgetParam);
          setMaxBudgetPerPerson(
            Number.isFinite(parsedBudgetParam) && parsedBudgetParam >= 1
              ? String(Math.min(parsedBudgetParam, detailRes.group.maxBudgetPerPerson))
              : String(detailRes.group.maxBudgetPerPerson)
          );
          setTitle((prev) => prev || `${detailRes.group.name} Dinner`);
        }
      } catch (err) {
        if (signal?.aborted) return;
        setLoadError(
          err instanceof ApiClientError ? err.message : 'Unable to load group details.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [routeGroupId, activeGroupId, initialBudgetParam, setActiveGroupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const handleGroupChange = async (newGroupId: string) => {
    setSelectedGroupId(newGroupId);
    setActiveGroupId(newGroupId || null);
    setGroupDetail(null);
    setSubmitError(null);
    if (!newGroupId) return;
    try {
      const res = await apiClient.groups.getDetail(newGroupId);
      setGroupDetail(res.group);
      setPartySize(String(Math.max(1, res.group.memberCount)));
      setMaxBudgetPerPerson(String(res.group.maxBudgetPerPerson));
      setTitle(`${res.group.name} Dinner`);
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load details for the selected group.'
      );
    }
  };

  const validateAll = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!selectedGroupId) errors.group = 'Please select a group.';
    if (title.trim().length < 2) errors.title = 'Plan title must be at least 2 characters.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(diningDate)) {
      errors.diningDate = 'Select a valid dining date (YYYY-MM-DD).';
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime)) {
      errors.preferredTime = 'Select a valid preferred time (HH:MM).';
    }
    if (locationArea.trim().length < 2) {
      errors.locationArea = 'Enter a neighborhood or area (at least 2 characters).';
    }
    const parsedParty = Number(partySize);
    if (!Number.isInteger(parsedParty) || parsedParty < 1 || parsedParty > 100) {
      errors.partySize = 'Number of people must be a whole number between 1 and 100.';
    }
    const parsedBudget = Number(maxBudgetPerPerson);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 1) {
      errors.maxBudgetPerPerson = 'Max budget per person must be at least $1.';
    }
    const parsedDist = Number(maxDistanceKm);
    if (!Number.isFinite(parsedDist) || parsedDist < 0.5 || parsedDist > 100) {
      errors.maxDistanceKm = 'Preferred distance must be between 0.5 and 100 km.';
    }
    return errors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    const errors = validateAll();
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setSubmitError('Please fix the highlighted dining plan fields before continuing.');
      errorSummaryRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.dine.createPlan(selectedGroupId, {
        title: title.trim(),
        diningDate,
        preferredTime,
        locationArea: locationArea.trim(),
        partySize: Number(partySize),
        maxBudgetPerPerson: Number(maxBudgetPerPerson),
        maxDistanceKm: Number(maxDistanceKm),
        occasion: occasion.trim(),
        additionalRequirements: additionalRequirements.trim()
      });
      notify('Dining plan created! Now review SquadAI constraints and shortlist.', 'success');
      const nextQuery = initialCuisine
        ? `?cuisine=${encodeURIComponent(initialCuisine)}`
        : '';
      navigate(`/groups/${selectedGroupId}/dine/${res.plan.id}${nextQuery}`);
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError ? err.message : 'Unable to create dining plan.'
      );
      errorSummaryRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <section className="sc-dine-page">
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading group dining setup…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="sc-dine-page">
        <Container narrow>
          <Button to="/dine" variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to SquadDine
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load dining setup">
              <p style={{ margin: '0 0 var(--space-3)' }}>{loadError}</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void loadData()}>
                <RefreshCw size={14} aria-hidden="true" />
                Retry
              </Button>
            </AlertBanner>
          </div>
        </Container>
      </section>
    );
  }

  const isHost = groupDetail?.currentUserRole === 'HOST';

  return (
    <section className="sc-dine-page" aria-labelledby="create-plan-title">
      <Container narrow>
        <div className="sc-dine-top">
          <Button
            to={selectedGroupId ? `/groups/${selectedGroupId}` : '/dine'}
            variant="ghost"
            size="sm"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <Badge tone="coral">SquadDine • Step 2</Badge>
        </div>

        <Card elevated style={{ gap: 'var(--space-5)' }}>
          <div>
            <h1 id="create-plan-title" style={{ fontSize: 'var(--text-h2)', margin: 0 }}>
              Create a Group Dining Plan
            </h1>
            <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-2)' }}>
              Set the date, neighborhood, party size, budget cap, and distance limit for your
              group outing. SquadAI will automatically combine this with your members&apos;
              dietary constraints.
            </p>
          </div>

          {recSessionId || initialCuisine ? (
            <AlertBanner tone="success" title="Pre-filled from SquadAI recommendation">
              {recTitle ? `Focused on "${recTitle}"` : 'Using your SquadAI context'}
              {initialCuisine ? ` (${initialCuisine} cuisine)` : ''}. Group allergies, dietary
              floor, and tightest individual budget remain strictly enforced.
            </AlertBanner>
          ) : null}

          {!groupDetail || groups.length === 0 ? (
            <AlertBanner tone="warning" title="No group available">
              Create or join a group as HOST before creating a dining plan.
            </AlertBanner>
          ) : !isHost ? (
            <AlertBanner tone="warning" title="Host permission required">
              Only the group HOST can create a dining plan for <strong>{groupDetail.name}</strong>.
              Select a group where you are the HOST, or ask the host to create the plan.
            </AlertBanner>
          ) : null}

          {submitError ? (
            <div ref={errorSummaryRef} tabIndex={-1}>
              <AlertBanner tone="error" title="Could not create dining plan">
                {submitError}
              </AlertBanner>
            </div>
          ) : null}

          <form
            aria-labelledby="create-plan-title"
            onSubmit={handleSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
            noValidate
          >
            <div>
              <label htmlFor={groupSelectId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                Group
              </label>
              <select
                id={groupSelectId}
                name="groupId"
                className="sc-dine-select"
                value={selectedGroupId}
                onChange={(e) => void handleGroupChange(e.target.value)}
                disabled={Boolean(routeGroupId)}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.role} • {g.memberCount} members)
                  </option>
                ))}
              </select>
            </div>

            <FormField
              label="Dining plan title"
              name="title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFieldErrors((prev) => ({ ...prev, title: '' }));
              }}
              error={fieldErrors.title}
              required
              placeholder="e.g., Friday Team Dinner"
            />

            <div className="sc-dine-form-grid">
              <FormField
                label="Dining date"
                name="diningDate"
                type="date"
                value={diningDate}
                onChange={(e) => {
                  setDiningDate(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, diningDate: '' }));
                }}
                error={fieldErrors.diningDate}
                required
              />

              <FormField
                label="Preferred time"
                name="preferredTime"
                type="time"
                value={preferredTime}
                onChange={(e) => {
                  setPreferredTime(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, preferredTime: '' }));
                }}
                error={fieldErrors.preferredTime}
                required
              />
            </div>

            <div className="sc-dine-form-grid">
              <FormField
                label="Location or area"
                name="locationArea"
                list={areaListId}
                value={locationArea}
                onChange={(e) => {
                  setLocationArea(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, locationArea: '' }));
                }}
                error={fieldErrors.locationArea}
                hint="e.g., Downtown, Midtown, Arts District, Riverside"
                required
              />
              <datalist id={areaListId}>
                <option value="Downtown" />
                <option value="Midtown" />
                <option value="Arts District" />
                <option value="Riverside" />
                <option value="University Quarter" />
              </datalist>

              <FormField
                label="Number of people"
                name="partySize"
                type="number"
                min="1"
                max="100"
                inputMode="numeric"
                value={partySize}
                onChange={(e) => {
                  setPartySize(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, partySize: '' }));
                }}
                error={fieldErrors.partySize}
                required
              />
            </div>

            <div className="sc-dine-form-grid">
              <FormField
                label="Max budget per person ($)"
                name="maxBudgetPerPerson"
                type="number"
                min="1"
                step="1"
                inputMode="decimal"
                value={maxBudgetPerPerson}
                onChange={(e) => {
                  setMaxBudgetPerPerson(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, maxBudgetPerPerson: '' }));
                }}
                error={fieldErrors.maxBudgetPerPerson}
                hint="Tightened automatically if any member has a lower individual budget."
                required
              />

              <FormField
                label="Preferred travel distance (km)"
                name="maxDistanceKm"
                type="number"
                min="0.5"
                max="100"
                step="0.5"
                inputMode="decimal"
                value={maxDistanceKm}
                onChange={(e) => {
                  setMaxDistanceKm(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, maxDistanceKm: '' }));
                }}
                error={fieldErrors.maxDistanceKm}
                required
              />
            </div>

            <FormField
              label="Occasion"
              name="occasion"
              optionalText="Optional"
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              placeholder="e.g., Birthday celebration, Sprint retro dinner"
            />

            <FormField
              label="Additional requirements"
              name="additionalRequirements"
              multiline
              optionalText="Optional"
              value={additionalRequirements}
              onChange={(e) => setAdditionalRequirements(e.target.value)}
              placeholder="e.g., Quiet table for conversation, wheelchair accessible, patio seating preferred"
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => navigate(selectedGroupId ? `/groups/${selectedGroupId}` : '/dine')}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={submitting || !isHost}
              >
                <CalendarPlus size={16} aria-hidden="true" />
                {submitting ? 'Creating Dining Plan…' : 'Create Dining Plan'}
              </Button>
            </div>
          </form>
        </Card>
      </Container>
    </section>
  );
}
