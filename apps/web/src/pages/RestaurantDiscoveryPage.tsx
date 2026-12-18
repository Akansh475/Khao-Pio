import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { ArrowLeft, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  CUISINE_OPTIONS,
  DIETARY_STYLE_OPTIONS,
  type DietaryStyle,
  type RestaurantDto,
  type RestaurantProviderMetaDto
} from '@squadchoice/shared';
import { RestaurantCard } from '../components/dine/RestaurantCard';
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

export function RestaurantDiscoveryPage() {
  const { groupId: routeGroupId, planId } = useParams<{ groupId?: string; planId?: string }>();
  const [searchParams] = useSearchParams();
  const groupId = routeGroupId ?? searchParams.get('groupId') ?? undefined;
  const initialExcludedAllergens = searchParams.get('excludedAllergens') ?? '';

  const cuisineId = useId();
  const ratingId = useId();
  const dietaryId = useId();
  const vegId = useId();

  const [query, setQuery] = useState(searchParams.get('query') ?? '');
  const [cuisine, setCuisine] = useState(searchParams.get('cuisine') ?? '');
  const [maxBudget, setMaxBudget] = useState(searchParams.get('maxBudget') ?? '');
  const [minRating, setMinRating] = useState(searchParams.get('minRating') ?? '');
  const [maxDistance, setMaxDistance] = useState(searchParams.get('maxDistance') ?? '');
  const [dietaryStyle, setDietaryStyle] = useState<DietaryStyle | ''>(
    (searchParams.get('dietaryStyle') as DietaryStyle | '') ?? ''
  );
  const [vegetarianOnly, setVegetarianOnly] = useState(
    searchParams.get('vegetarianOnly') === 'true'
  );
  const [excludedAllergens, setExcludedAllergens] = useState<string[]>(() =>
    initialExcludedAllergens
      ? initialExcludedAllergens
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : []
  );

  const [restaurants, setRestaurants] = useState<RestaurantDto[]>([]);
  const [provider, setProvider] = useState<RestaurantProviderMetaDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(
    async (
      overrides?: {
        query?: string;
        cuisine?: string;
        maxBudget?: string;
        minRating?: string;
        maxDistance?: string;
        dietaryStyle?: DietaryStyle | '';
        vegetarianOnly?: boolean;
        excludedAllergens?: string[];
      },
      signal?: AbortSignal
    ) => {
      setLoading(true);
      setError(null);
      const q = overrides?.query ?? query;
      const c = overrides?.cuisine ?? cuisine;
      const b = overrides?.maxBudget ?? maxBudget;
      const r = overrides?.minRating ?? minRating;
      const d = overrides?.maxDistance ?? maxDistance;
      const ds = overrides?.dietaryStyle ?? dietaryStyle;
      const veg = overrides?.vegetarianOnly ?? vegetarianOnly;
      const allergens = overrides?.excludedAllergens ?? excludedAllergens;

      try {
        const res = await apiClient.dine.searchRestaurants(
          {
            query: q.trim() || undefined,
            cuisine: c || undefined,
            maxBudgetPerPerson: b ? Number(b) : undefined,
            minRating: r ? Number(r) : undefined,
            maxDistanceKm: d ? Number(d) : undefined,
            dietaryStyle: ds || undefined,
            vegetarianFriendlyOnly: veg || undefined,
            excludedAllergens: allergens.length > 0 ? allergens : undefined
          },
          signal
        );
        setRestaurants(res.restaurants);
        setProvider(res.provider);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to search restaurants right now.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [query, cuisine, maxBudget, minRating, maxDistance, dietaryStyle, vegetarianOnly, excludedAllergens]
  );

  useEffect(() => {
    const controller = new AbortController();
    void runSearch(undefined, controller.signal);
    return () => controller.abort();
    // Initial load only; filter form submits explicitly trigger search
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSearch();
  };

  const handleReset = () => {
    setQuery('');
    setCuisine('');
    setMaxBudget('');
    setMinRating('');
    setMaxDistance('');
    setDietaryStyle('');
    setVegetarianOnly(false);
    setExcludedAllergens([]);
    void runSearch({
      query: '',
      cuisine: '',
      maxBudget: '',
      minRating: '',
      maxDistance: '',
      dietaryStyle: '',
      vegetarianOnly: false,
      excludedAllergens: []
    });
  };

  return (
    <section className="sc-dine-page" aria-labelledby="discovery-heading">
      <Container>
        <div className="sc-dine-top">
          <Button
            to={
              groupId && planId
                ? `/groups/${groupId}/dine/${planId}`
                : groupId
                  ? `/groups/${groupId}/ai`
                  : '/dine'
            }
            variant="ghost"
            size="sm"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            {groupId && planId
              ? 'Back to Dining Plan'
              : groupId
                ? 'Back to SquadAI'
                : 'Back to SquadDine'}
          </Button>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            {provider ? (
              <Badge tone={provider.mode === 'live' ? 'sage' : provider.mode === 'demo' ? 'amber' : 'coral'}>
                {provider.mode === 'live'
                  ? 'Live Provider'
                  : provider.mode === 'demo'
                    ? 'Demo Catalog'
                    : 'Provider Unavailable'}
              </Badge>
            ) : null}
          </div>
        </div>

        <Card elevated className="sc-dine-hero">
          <div>
            <h1 id="discovery-heading" style={{ fontSize: 'var(--text-h2)', margin: 0 }}>
              Restaurant Discovery &amp; Filters
            </h1>
            <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-2)' }}>
              Filter venues by cuisine, budget per person, rating, travel distance, and verified
              dietary compatibility.
            </p>
          </div>

          {provider?.mode === 'demo' && provider.message ? (
            <AlertBanner tone="warning" title="Demo Restaurant Data Notice">
              {provider.message}
            </AlertBanner>
          ) : null}

          {provider?.mode === 'unavailable' ? (
            <AlertBanner tone="error" title="Restaurant Provider Unavailable">
              {provider.message ??
                'The external restaurant API did not respond. Please try again later.'}
            </AlertBanner>
          ) : null}

          <div role="search">
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div className="sc-dine-filters">
                <FormField
                  label="Search name, dish, or area"
                  name="query"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="e.g., Mediterranean, Downtown, tacos"
                />

                <div>
                  <label htmlFor={cuisineId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                    Cuisine
                  </label>
                  <select
                    id={cuisineId}
                    name="cuisine"
                    className="sc-dine-select"
                    value={cuisine}
                    onChange={(e) => setCuisine(e.target.value)}
                  >
                    <option value="">All Cuisines</option>
                    {CUISINE_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <FormField
                  label="Max budget / person ($)"
                  name="maxBudgetPerPerson"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="decimal"
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(e.target.value)}
                  placeholder="e.g., 25"
                />

                <div>
                  <label htmlFor={ratingId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                    Minimum rating
                  </label>
                  <select
                    id={ratingId}
                    name="minRating"
                    className="sc-dine-select"
                    value={minRating}
                    onChange={(e) => setMinRating(e.target.value)}
                  >
                    <option value="">Any Rating</option>
                    <option value="4.0">4.0+ Stars</option>
                    <option value="4.5">4.5+ Stars</option>
                    <option value="4.7">4.7+ Stars</option>
                  </select>
                </div>

                <FormField
                  label="Max distance (km)"
                  name="maxDistanceKm"
                  type="number"
                  min="0.5"
                  step="0.5"
                  inputMode="decimal"
                  value={maxDistance}
                  onChange={(e) => setMaxDistance(e.target.value)}
                  placeholder="e.g., 5"
                />

                <div>
                  <label htmlFor={dietaryId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                    Dietary compatibility
                  </label>
                  <select
                    id={dietaryId}
                    name="dietaryStyle"
                    className="sc-dine-select"
                    value={dietaryStyle}
                    onChange={(e) => setDietaryStyle(e.target.value as DietaryStyle | '')}
                  >
                    <option value="">Any Dietary Style</option>
                    {DIETARY_STYLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 'var(--space-3)'
                }}
              >
                <label
                  htmlFor={vegId}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: 'var(--text-sm)', fontWeight: 600 }}
                >
                  <input
                    id={vegId}
                    type="checkbox"
                    checked={vegetarianOnly}
                    onChange={(e) => setVegetarianOnly(e.target.checked)}
                  />
                  Verified Vegetarian-Friendly Only
                </label>

                <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                  <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
                    <RotateCcw size={15} aria-hidden="true" />
                    Reset Filters
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={loading}>
                    <Search size={15} aria-hidden="true" />
                    {loading ? 'Searching…' : 'Apply Filters'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </Card>

        {error ? (
          <AlertBanner tone="error" title="Could not search restaurants">
            <p style={{ margin: '0 0 var(--space-2)' }}>{error}</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void runSearch()}>
              <RefreshCw size={14} aria-hidden="true" />
              Retry
            </Button>
          </AlertBanner>
        ) : null}

        {loading ? (
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Discovering compatible restaurants…</p>
          </Card>
        ) : restaurants.length === 0 ? (
          <Card elevated style={{ gap: 'var(--space-3)' }}>
            <h2 style={{ margin: 0 }}>No restaurants match those filters</h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
              {provider?.mode === 'unavailable'
                ? 'The restaurant provider is temporarily unavailable.'
                : 'Try increasing your budget cap, widening the travel distance, or resetting filters.'}
            </p>
            <div>
              <Button type="button" variant="secondary" size="sm" onClick={handleReset}>
                Reset Filters
              </Button>
            </div>
          </Card>
        ) : (
          <div>
            <p
              role="status"
              style={{
                color: 'var(--text-secondary)',
                fontSize: 'var(--text-sm)',
                marginBlockEnd: 'var(--space-4)'
              }}
            >
              Showing <strong>{restaurants.length}</strong>{' '}
              {restaurants.length === 1 ? 'restaurant' : 'restaurants'}{' '}
              {provider?.isDemo ? '(clearly labelled demo venues)' : ''}
            </p>
            <div className="sc-dine-restaurant-grid">
              {restaurants.map((restaurant) => {
                const detailQs = new URLSearchParams();
                if (groupId) detailQs.set('groupId', groupId);
                if (planId) detailQs.set('planId', planId);
                const detailQuery = detailQs.toString();
                return (
                  <RestaurantCard
                    key={restaurant.id}
                    restaurant={restaurant}
                    detailTo={`/dine/restaurants/${encodeURIComponent(restaurant.id)}${detailQuery ? `?${detailQuery}` : ''}`}
                  />
                );
              })}
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}
