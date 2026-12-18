import { useCallback, useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Leaf,
  MapPin,
  RefreshCw,
  ShoppingBag,
  Star,
  Tag,
  UtensilsCrossed
} from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import type {
  DiningCostEstimateDto,
  RestaurantDto,
  RestaurantProviderMetaDto
} from '@squadchoice/shared';
import { CostEstimateCard } from '../components/dine/CostEstimateCard';
import { ReservationHandoffCard } from '../components/dine/ReservationHandoffCard';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';
import './SquadDinePages.css';

export function RestaurantDetailPage() {
  const { restaurantId } = useParams<{ restaurantId: string }>();
  const [searchParams] = useSearchParams();
  const groupId = searchParams.get('groupId');
  const planId = searchParams.get('planId');
  const { status } = useAuth();
  const { activeGroup } = useActiveGroup();
  const { notify } = useToast();
  const partyInputId = useId();

  const effectiveGroupId = groupId || activeGroup?.id || null;

  const [partySize, setPartySize] = useState(4);
  const [restaurant, setRestaurant] = useState<RestaurantDto | null>(null);
  const [provider, setProvider] = useState<RestaurantProviderMetaDto | null>(null);
  const [costEstimate, setCostEstimate] = useState<DiningCostEstimateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRestaurant = useCallback(
    async (guests: number, signal?: AbortSignal) => {
      if (!restaurantId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.dine.getRestaurant(restaurantId, guests, signal);
        setRestaurant(res.restaurant);
        setProvider(res.provider);
        setCostEstimate(res.costEstimate);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to load restaurant details.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [restaurantId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRestaurant(partySize, controller.signal);
    return () => controller.abort();
  }, [loadRestaurant, partySize]);

  const handleCopyContact = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Venue contact details copied to clipboard.', 'success');
    } catch {
      notify(text, 'info');
    }
  };

  if (loading && !restaurant) {
    return (
      <section className="sc-dine-page">
        <Container>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading restaurant profile…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !restaurant) {
    return (
      <section className="sc-dine-page">
        <Container narrow>
          <Button
            to={
              groupId && planId
                ? `/groups/${groupId}/dine/${planId}`
                : groupId
                  ? `/groups/${groupId}`
                  : '/dine/discover'
            }
            variant="ghost"
            size="sm"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load restaurant">
              <p style={{ margin: '0 0 var(--space-3)' }}>{error ?? 'Restaurant not found.'}</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void loadRestaurant(partySize)}
              >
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
    <section className="sc-dine-page" aria-labelledby="restaurant-detail-title">
      <Container>
        <div className="sc-dine-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button
              to={
                groupId && planId
                  ? `/groups/${groupId}/dine/${planId}`
                  : '/dine/discover'
              }
              variant="ghost"
              size="sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              {groupId && planId ? 'Back to Dining Plan' : 'All Restaurants'}
            </Button>
            {groupId ? (
              <Button to={`/groups/${groupId}`} variant="ghost" size="sm">
                Group Dashboard
              </Button>
            ) : null}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
            {status === 'authenticated' ? (
              <Button
                to={
                  effectiveGroupId
                    ? `/groups/${effectiveGroupId}/order/new?restaurantId=${encodeURIComponent(restaurant.id)}${planId ? `&diningPlanId=${encodeURIComponent(planId)}` : ''}`
                    : `/order/new?restaurantId=${encodeURIComponent(restaurant.id)}`
                }
                variant="primary"
                size="sm"
              >
                <ShoppingBag size={14} aria-hidden="true" />
                Start SquadOrder
              </Button>
            ) : null}
            {status === 'authenticated' && effectiveGroupId && !planId ? (
              <Button
                to={`/groups/${effectiveGroupId}/dine/new?cuisine=${encodeURIComponent(restaurant.cuisine)}&recTitle=${encodeURIComponent(restaurant.name)}`}
                variant="secondary"
                size="sm"
              >
                <UtensilsCrossed size={14} aria-hidden="true" />
                Plan in SquadDine
              </Button>
            ) : null}
            <Badge tone={restaurant.isDemoData ? 'amber' : 'sage'}>
              {restaurant.sourceLabel}
            </Badge>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          {provider?.mode === 'demo' ? (
            <AlertBanner tone="warning" title="Simulated Demo Restaurant Data">
              Ratings, offers, opening hours, and booking links on this page belong to the SquadDine
              demo catalog and are not live venue inventory.
            </AlertBanner>
          ) : null}

          <Card elevated>
            <div className="sc-dine-detail-hero">
              {restaurant.images[0] ? (
                <img
                  src={restaurant.images[0]}
                  alt={`${restaurant.name} hero`}
                  className="sc-dine-detail-image"
                />
              ) : null}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <Badge tone="coral">{restaurant.cuisine}</Badge>
                  <Badge tone="neutral">
                    {restaurant.priceTier} • ~${restaurant.estimatedPricePerPerson}/person
                  </Badge>
                  {restaurant.dietaryCompatibility.vegetarianFriendlyVerified ? (
                    <Badge tone="sage">
                      <Leaf size={12} aria-hidden="true" />
                      Vegetarian-Friendly Verified
                    </Badge>
                  ) : null}
                </div>

                <h1 id="restaurant-detail-title" style={{ fontSize: 'var(--text-h2)', margin: 0 }}>
                  {restaurant.name}
                </h1>
                <p style={{ color: 'var(--text-secondary)', margin: 0 }}>{restaurant.description}</p>

                <div className="sc-restaurant-card__meta">
                  <span className="sc-restaurant-card__meta-item">
                    <MapPin size={15} aria-hidden="true" />
                    {restaurant.address}
                    {restaurant.distanceKm !== null ? ` (${restaurant.distanceKm} km)` : ''}
                  </span>
                  {restaurant.rating !== null ? (
                    <span className="sc-restaurant-card__meta-item">
                      <Star size={15} aria-hidden="true" />
                      {restaurant.rating.toFixed(1)}
                      {restaurant.reviewCount !== null
                        ? ` (${restaurant.reviewCount} reviews)`
                        : ''}
                    </span>
                  ) : null}
                  {restaurant.openingHours ? (
                    <span className="sc-restaurant-card__meta-item">
                      <Clock size={15} aria-hidden="true" />
                      Hours: {restaurant.openingHours}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </Card>

          <div className="sc-dine-grid-2">
            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <h2 style={{ margin: 0 }}>Dietary &amp; Allergen Profile</h2>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>
                    Vegetarian options:{' '}
                    <strong>
                      {restaurant.dietaryCompatibility.vegetarianFriendlyVerified
                        ? 'Verified available'
                        : 'Unverified'}
                    </strong>
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>
                    Vegan options:{' '}
                    <strong>
                      {restaurant.dietaryCompatibility.veganOptionsVerified
                        ? 'Verified available'
                        : 'Limited / ask venue'}
                    </strong>
                  </span>
                </div>
              </div>

              <div>
                <strong style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  Supported Restrictions
                </strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBlockStart: 'var(--space-2)' }}>
                  {restaurant.dietaryCompatibility.supportedRestrictions.map((item) => (
                    <Badge key={item} tone="sage">
                      {item}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <strong style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  Kitchen Allergen Warnings
                </strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBlockStart: 'var(--space-2)' }}>
                  {restaurant.dietaryCompatibility.allergenWarnings.length > 0 ? (
                    restaurant.dietaryCompatibility.allergenWarnings.map((allergen) => (
                      <Badge key={allergen} tone="coral">
                        <AlertTriangle size={12} aria-hidden="true" />
                        {allergen}
                      </Badge>
                    ))
                  ) : (
                    <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                      No major core allergens flagged in profile (always confirm severe allergies
                      with venue staff).
                    </span>
                  )}
                </div>
              </div>
            </Card>

            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <h2 style={{ margin: 0 }}>Offers &amp; Discounts</h2>
              {restaurant.offers.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                  No active offers listed for this restaurant.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {restaurant.offers.map((offer) => (
                    <div
                      key={offer.id}
                      style={{
                        padding: 'var(--space-3)',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--accent-amber-bg)',
                        border: '1px solid var(--border-subtle)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}>
                        <Tag size={15} aria-hidden="true" />
                        <span>{offer.title}</span>
                      </div>
                      <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)' }}>
                        {offer.description}
                      </p>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {offer.termsNote}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label htmlFor={partyInputId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                  Preview Cost Estimate for Party Size
                </label>
                <select
                  id={partyInputId}
                  className="sc-dine-select"
                  value={partySize}
                  onChange={(e) => setPartySize(Number(e.target.value))}
                >
                  {[2, 4, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      {n} Guests
                    </option>
                  ))}
                </select>
              </div>
            </Card>
          </div>

          {costEstimate ? (
            <CostEstimateCard estimate={costEstimate} restaurantName={restaurant.name} />
          ) : null}

          <ReservationHandoffCard
            restaurant={restaurant}
            onCopyContact={(text) => void handleCopyContact(text)}
          />
        </div>
      </Container>
    </section>
  );
}
