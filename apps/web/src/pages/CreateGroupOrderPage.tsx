import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, RefreshCw, ShoppingBag, Sparkles } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type {
  GroupSummaryDto,
  OrderAiRecommendationResultDto,
  OrderFulfillmentType,
  RestaurantDto
} from '@squadchoice/shared';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Badge, Button, Card, Container, FormField } from '../components/ui';
import './SquadOrderPages.css';

function toLocalDatetimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CreateGroupOrderPage() {
  const { groupId: routeGroupId } = useParams<{ groupId?: string }>();
  const [searchParams] = useSearchParams();
  const queryGroupId = searchParams.get('groupId') ?? '';
  const initialRestaurantId = searchParams.get('restaurantId') ?? '';
  const diningPlanId = searchParams.get('diningPlanId') ?? '';
  const recSessionId = searchParams.get('recSessionId') ?? '';
  const navigate = useNavigate();
  const { activeGroupId, setActiveGroupId } = useActiveGroup();
  const { notify } = useToast();

  const groupSelectId = useId();
  const restaurantSelectId = useId();
  const fulfillmentSelectId = useId();
  const openNowId = useId();
  const errorSummaryRef = useRef<HTMLDivElement | null>(null);

  const [groups, setGroups] = useState<GroupSummaryDto[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantDto[]>([]);
  const [aiRecs, setAiRecs] = useState<OrderAiRecommendationResultDto | null>(null);

  const [groupId, setGroupId] = useState(routeGroupId ?? queryGroupId);
  const [restaurantId, setRestaurantId] = useState(initialRestaurantId);
  const [title, setTitle] = useState('');
  const [orderDeadline, setOrderDeadline] = useState(() =>
    toLocalDatetimeInputValue(new Date(Date.now() + 2 * 60 * 60 * 1000))
  );
  const [fulfillmentType, setFulfillmentType] = useState<OrderFulfillmentType>('DELIVERY');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [maxIndividualBudget, setMaxIndividualBudget] = useState('');
  const [instructions, setInstructions] = useState('');
  const [openImmediately, setOpenImmediately] = useState(true);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadInitial = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      try {
        const [groupRes, restRes] = await Promise.all([
          apiClient.groups.list(signal),
          apiClient.order.discoverRestaurants({}, signal)
        ]);
        const groupList = Array.isArray(groupRes?.groups) ? groupRes.groups : [];
        const restList = Array.isArray(restRes?.restaurants) ? restRes.restaurants : [];
        setGroups(groupList);
        setRestaurants(restList);

        const requestedGroupId = routeGroupId || queryGroupId || activeGroupId || '';
        const targetGroup =
          groupList.find((g) => g.id === requestedGroupId) ??
          groupList.find((g) => g.role === 'HOST') ??
          groupList[0];
        if (targetGroup) {
          setGroupId(targetGroup.id);
          setActiveGroupId(targetGroup.id);
          setTitle((prev) => prev || `${targetGroup.name} Lunch Order`);
          setMaxIndividualBudget((prev) => prev || String(targetGroup.maxBudgetPerPerson));
        }

        if (!initialRestaurantId && restList[0]) {
          setRestaurantId(restList[0].id);
        }
      } catch (err) {
        if (signal?.aborted) return;
        setLoadError(
          err instanceof ApiClientError ? err.message : 'Unable to load order creation setup.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [routeGroupId, queryGroupId, activeGroupId, initialRestaurantId, setActiveGroupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadInitial(controller.signal);
    return () => controller.abort();
  }, [loadInitial]);

  useEffect(() => {
    if (!groupId) return;
    const controller = new AbortController();
    void apiClient.order
      .getGroupRestaurantRecommendations(groupId, controller.signal)
      .then((res) => setAiRecs(res.recommendations))
      .catch(() => {
        // Non-blocking AI helper
      });
    return () => controller.abort();
  }, [groupId]);

  const selectedGroup = groups.find((g) => g.id === groupId) ?? null;
  const isHost = selectedGroup?.role === 'HOST';

  const validate = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!groupId) errs.groupId = 'Select a group.';
    if (!restaurantId) errs.restaurantId = 'Select a restaurant.';
    if (title.trim().length < 2) errs.title = 'Order title must be at least 2 characters.';
    const parsedDeadline = Date.parse(orderDeadline);
    if (Number.isNaN(parsedDeadline) || parsedDeadline <= Date.now()) {
      errs.orderDeadline = 'Ordering deadline must be in the future.';
    }
    if (fulfillmentType === 'DELIVERY' && deliveryAddress.trim().length < 3) {
      errs.deliveryAddress = 'Enter a delivery address for delivery orders.';
    }
    if (maxIndividualBudget.trim() !== '') {
      const num = Number(maxIndividualBudget);
      if (!Number.isFinite(num) || num < 1) {
        errs.maxIndividualBudget = 'Maximum individual budget must be at least $1.';
      }
    }
    return errs;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setSubmitError('Please fix the highlighted fields before creating this order.');
      errorSummaryRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.order.createOrder({
        groupId,
        restaurantId,
        title: title.trim(),
        orderDeadline: new Date(Date.parse(orderDeadline)).toISOString(),
        fulfillmentType,
        deliveryAddress: fulfillmentType === 'DELIVERY' ? deliveryAddress.trim() : '',
        maxIndividualBudget:
          maxIndividualBudget.trim() !== '' ? Number(maxIndividualBudget) : null,
        instructions: instructions.trim(),
        openImmediately,
        diningPlanId: diningPlanId || null
      });
      notify('Group order created!', 'success');
      navigate(`/order/${res.order.id}`);
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError ? err.message : 'Unable to create group order.'
      );
      errorSummaryRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <section className="sc-order-page">
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading SquadOrder setup…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="sc-order-page">
        <Container narrow>
          <Button to={routeGroupId ? `/groups/${routeGroupId}` : '/order'} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load SquadOrder setup">
              <p style={{ margin: '0 0 var(--space-3)' }}>{loadError}</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void loadInitial()}>
                <RefreshCw size={14} aria-hidden="true" />
                Retry
              </Button>
            </AlertBanner>
          </div>
        </Container>
      </section>
    );
  }

  return (
    <section className="sc-order-page" aria-labelledby="create-order-title">
      <Container narrow>
        <div className="sc-order-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={groupId ? `/groups/${groupId}` : '/order'} variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              {groupId ? 'Back to Group Dashboard' : 'Back to SquadOrder'}
            </Button>
            {diningPlanId && groupId ? (
              <Button to={`/groups/${groupId}/dine/${diningPlanId}`} variant="ghost" size="sm">
                Back to Dining Plan
              </Button>
            ) : null}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Badge tone="amber">SquadOrder • New Group Order</Badge>
            {diningPlanId ? <Badge tone="sage">Linked to SquadDine Plan</Badge> : null}
            {recSessionId ? <Badge tone="sage">From SquadAI</Badge> : null}
          </div>
        </div>

        <Card elevated style={{ gap: 'var(--space-5)' }}>
          <div>
            <h1 id="create-order-title" style={{ fontSize: 'var(--text-h2)', margin: 0 }}>
              Create a Group Food Order
            </h1>
            <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-2)' }}>
              Choose a restaurant, set an ordering deadline, and open a shared cart for your squad.
            </p>
          </div>

          {selectedGroup && !isHost ? (
            <AlertBanner tone="warning" title="Host permission required">
              Only the group HOST can create orders for <strong>{selectedGroup.name}</strong>.
            </AlertBanner>
          ) : null}

          {aiRecs && aiRecs.restaurantRecommendations.length > 0 ? (
            <Card style={{ background: 'var(--bg-surface-muted)', gap: 'var(--space-3)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <Sparkles size={16} aria-hidden="true" />
                <strong>SquadAI Top Picks for {selectedGroup?.name}</strong>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                {aiRecs.restaurantRecommendations.slice(0, 3).map((rec) => (
                  <Button
                    key={rec.restaurant.id}
                    type="button"
                    variant={restaurantId === rec.restaurant.id ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setRestaurantId(rec.restaurant.id)}
                  >
                    {rec.restaurant.name} ({rec.compatibilityScore}% match)
                  </Button>
                ))}
              </div>
            </Card>
          ) : null}

          {submitError ? (
            <div ref={errorSummaryRef} tabIndex={-1}>
              <AlertBanner tone="error" title="Could not create group order">
                {submitError}
              </AlertBanner>
            </div>
          ) : null}

          <form
            aria-labelledby="create-order-title"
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
                className="sc-order-select"
                value={groupId}
                disabled={Boolean(routeGroupId)}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setGroupId(nextId);
                  setActiveGroupId(nextId || null);
                  const found = groups.find((g) => g.id === nextId);
                  if (found) {
                    setTitle(`${found.name} Lunch Order`);
                    setMaxIndividualBudget(String(found.maxBudgetPerPerson));
                  }
                }}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.role} • {g.memberCount} members)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={restaurantSelectId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                Restaurant
              </label>
              <select
                id={restaurantSelectId}
                className="sc-order-select"
                value={restaurantId}
                onChange={(e) => setRestaurantId(e.target.value)}
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.cuisine} • ~${r.estimatedPricePerPerson}/person •{' '}
                    {r.isDemoData ? 'Demo' : 'Live'})
                  </option>
                ))}
              </select>
            </div>

            <FormField
              label="Order title"
              name="title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFieldErrors((p) => ({ ...p, title: '' }));
              }}
              error={fieldErrors.title}
              required
            />

            <div className="sc-dine-form-grid">
              <FormField
                label="Ordering deadline (local time)"
                name="orderDeadline"
                type="datetime-local"
                value={orderDeadline}
                onChange={(e) => {
                  setOrderDeadline(e.target.value);
                  setFieldErrors((p) => ({ ...p, orderDeadline: '' }));
                }}
                error={fieldErrors.orderDeadline}
                required
              />

              <div>
                <label htmlFor={fulfillmentSelectId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                  Delivery or pickup preference
                </label>
                <select
                  id={fulfillmentSelectId}
                  className="sc-order-select"
                  value={fulfillmentType}
                  onChange={(e) => setFulfillmentType(e.target.value as OrderFulfillmentType)}
                >
                  <option value="DELIVERY">Group Delivery (shared delivery fee)</option>
                  <option value="PICKUP">Group Pickup ($0 delivery fee)</option>
                </select>
              </div>
            </div>

            {fulfillmentType === 'DELIVERY' ? (
              <FormField
                label="Delivery address"
                name="deliveryAddress"
                value={deliveryAddress}
                onChange={(e) => {
                  setDeliveryAddress(e.target.value);
                  setFieldErrors((p) => ({ ...p, deliveryAddress: '' }));
                }}
                error={fieldErrors.deliveryAddress}
                placeholder="e.g., 420 Innovation Way, Floor 4"
                required
              />
            ) : null}

            <FormField
              label="Maximum individual budget ($)"
              name="maxIndividualBudget"
              type="number"
              min="1"
              step="1"
              inputMode="decimal"
              optionalText="Optional"
              value={maxIndividualBudget}
              onChange={(e) => {
                setMaxIndividualBudget(e.target.value);
                setFieldErrors((p) => ({ ...p, maxIndividualBudget: '' }));
              }}
              error={fieldErrors.maxIndividualBudget}
              hint="Enforced per member when adding items to the shared cart."
            />

            <FormField
              label="Group instructions"
              name="instructions"
              multiline
              optionalText="Optional"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g., Label every container by member name; include napkins and utensils."
            />

            <label
              htmlFor={openNowId}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: 'var(--text-sm)', fontWeight: 600 }}
            >
              <input
                id={openNowId}
                type="checkbox"
                checked={openImmediately}
                onChange={(e) => setOpenImmediately(e.target.checked)}
              />
              Open ordering immediately so squad members can start adding items
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
              <Button type="button" variant="ghost" onClick={() => navigate('/order')}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={submitting || !isHost}>
                <ShoppingBag size={16} aria-hidden="true" />
                {submitting ? 'Creating Order…' : 'Create Group Order'}
              </Button>
            </div>
          </form>
        </Card>
      </Container>
    </section>
  );
}
