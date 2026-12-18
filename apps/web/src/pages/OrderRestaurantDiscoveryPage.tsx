import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { ArrowLeft, Plus, RefreshCw, RotateCcw, Search, Utensils } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CUISINE_OPTIONS,
  type RestaurantDto,
  type RestaurantMenuDto,
  type RestaurantProviderMetaDto
} from '@squadchoice/shared';
import { MenuItemCard } from '../components/order/MenuItemCard';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Badge, Button, Card, Container, FormField } from '../components/ui';
import './SquadOrderPages.css';

export function OrderRestaurantDiscoveryPage() {
  const { status } = useAuth();
  const { activeGroupId } = useActiveGroup();
  const [searchParams] = useSearchParams();
  const queryGroupId = searchParams.get('groupId');
  const targetGroupId = queryGroupId || activeGroupId || null;
  const navigate = useNavigate();
  const cuisineId = useId();

  const [query, setQuery] = useState(searchParams.get('query') ?? '');
  const [cuisine, setCuisine] = useState(searchParams.get('cuisine') ?? '');
  const [maxBudget, setMaxBudget] = useState(searchParams.get('maxBudget') ?? '');
  const [restaurants, setRestaurants] = useState<RestaurantDto[]>([]);
  const [provider, setProvider] = useState<RestaurantProviderMetaDto | null>(null);
  const [previewMenu, setPreviewMenu] = useState<RestaurantMenuDto | null>(null);
  const [loadingMenuId, setLoadingMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(
    async (
      overrides?: { query?: string; cuisine?: string; maxBudget?: string },
      signal?: AbortSignal
    ) => {
      setLoading(true);
      setError(null);
      const q = overrides?.query ?? query;
      const c = overrides?.cuisine ?? cuisine;
      const b = overrides?.maxBudget ?? maxBudget;
      try {
        const res = await apiClient.order.discoverRestaurants(
          {
            query: q.trim() || undefined,
            cuisine: c || undefined,
            maxBudgetPerPerson: b ? Number(b) : undefined
          },
          signal
        );
        setRestaurants(res.restaurants);
        setProvider(res.provider);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to discover restaurants.'
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [query, cuisine, maxBudget]
  );

  useEffect(() => {
    const controller = new AbortController();
    void runSearch(undefined, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runSearch();
  };

  const handleReset = () => {
    setQuery('');
    setCuisine('');
    setMaxBudget('');
    void runSearch({ query: '', cuisine: '', maxBudget: '' });
  };

  const handlePreviewMenu = async (restaurantId: string) => {
    setLoadingMenuId(restaurantId);
    try {
      const res = await apiClient.order.getRestaurantMenu(restaurantId);
      setPreviewMenu(res.menu);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load menu preview.');
    } finally {
      setLoadingMenuId(null);
    }
  };

  return (
    <section className="sc-order-page" aria-labelledby="order-discover-heading">
      <Container>
        <div className="sc-order-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to="/order" variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to SquadOrder
            </Button>
            {targetGroupId ? (
              <Button to={`/groups/${targetGroupId}`} variant="ghost" size="sm">
                Group Dashboard
              </Button>
            ) : null}
          </div>
          {provider ? (
            <Badge tone={provider.mode === 'live' ? 'sage' : provider.mode === 'demo' ? 'amber' : 'coral'}>
              {provider.mode === 'live' ? 'Live Provider' : provider.mode === 'demo' ? 'Demo Restaurants & Menus' : 'Provider Unavailable'}
            </Badge>
          ) : null}
        </div>

        <Card elevated className="sc-order-hero">
          <div>
            <h1 id="order-discover-heading" style={{ fontSize: 'var(--text-h2)', margin: 0 }}>
              Discover Restaurants &amp; Preview Menus
            </h1>
            <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-2)' }}>
              Search restaurants for group ordering, inspect menu items and allergens, and start an
              order directly.
            </p>
          </div>

          {provider?.isDemo && provider.message ? (
            <AlertBanner tone="warning" title="Demo Restaurant & Menu Data">
              {provider.message}
            </AlertBanner>
          ) : null}

          <div role="search">
            <form onSubmit={handleSubmit} className="sc-order-filters">
              <FormField
                label="Search restaurant name or dish"
                name="query"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g., Olive, Saffron, taco"
              />

              <div>
                <label htmlFor={cuisineId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                  Cuisine
                </label>
                <select
                  id={cuisineId}
                  className="sc-order-select"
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
                name="maxBudget"
                type="number"
                min="1"
                step="1"
                value={maxBudget}
                onChange={(e) => setMaxBudget(e.target.value)}
                placeholder="e.g., 25"
              />

              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={loading}>
                  <Search size={15} aria-hidden="true" />
                  Filter
                </Button>
              </div>
            </form>
          </div>
        </Card>

        {error ? (
          <AlertBanner tone="error" title="Could not discover restaurants">
            <p style={{ margin: '0 0 var(--space-2)' }}>{error}</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void runSearch()}>
              <RefreshCw size={14} aria-hidden="true" />
              Retry
            </Button>
          </AlertBanner>
        ) : null}

        {previewMenu ? (
          <Card elevated style={{ gap: 'var(--space-4)', marginBlockEnd: 'var(--space-6)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)' }}>
              <div>
                <h2 style={{ margin: 0 }}>Menu Preview — {previewMenu.restaurant.name}</h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                  {previewMenu.totalItems} items across {previewMenu.categories.length} categories
                  {previewMenu.isDemoData ? ' (Demo menu data)' : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                {status === 'authenticated' ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        targetGroupId
                          ? `/groups/${targetGroupId}/order/new?restaurantId=${encodeURIComponent(previewMenu.restaurant.id)}`
                          : `/order/new?restaurantId=${encodeURIComponent(previewMenu.restaurant.id)}`
                      )
                    }
                  >
                    <Plus size={15} aria-hidden="true" />
                    Start Group Order Here
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" size="sm" onClick={() => setPreviewMenu(null)}>
                  Close Preview
                </Button>
              </div>
            </div>

            {previewMenu.categories.map((cat) => (
              <div key={cat.id} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <h3 style={{ margin: 0 }}>{cat.name}</h3>
                <div className="sc-order-menu-grid">
                  {cat.items.map((item) => (
                    <MenuItemCard key={item.id} item={item} canOrder={false} />
                  ))}
                </div>
              </div>
            ))}
          </Card>
        ) : null}

        {loading ? (
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading restaurants…</p>
          </Card>
        ) : restaurants.length === 0 ? (
          <Card>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
              No restaurants matched your search criteria.
            </p>
          </Card>
        ) : (
          <div className="sc-order-grid-2">
            {restaurants.map((r) => (
              <Card key={r.id} elevated style={{ gap: 'var(--space-3)' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <Badge tone={r.isDemoData ? 'amber' : 'sage'}>
                    {r.isDemoData ? 'Demo Venue' : 'Live API'}
                  </Badge>
                  <Badge tone="coral">{r.cuisine}</Badge>
                  <Badge tone="neutral">~${r.estimatedPricePerPerson}/person</Badge>
                </div>

                <div>
                  <h2 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>{r.name}</h2>
                  <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                    {r.description}
                  </p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginTop: 'auto' }}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={loadingMenuId === r.id}
                    onClick={() => void handlePreviewMenu(r.id)}
                  >
                    <Utensils size={14} aria-hidden="true" />
                    {loadingMenuId === r.id ? 'Loading Menu…' : 'Preview Menu'}
                  </Button>
                  {status === 'authenticated' ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        navigate(
                          targetGroupId
                            ? `/groups/${targetGroupId}/order/new?restaurantId=${encodeURIComponent(r.id)}`
                            : `/order/new?restaurantId=${encodeURIComponent(r.id)}`
                        )
                      }
                    >
                      <Plus size={14} aria-hidden="true" />
                      Start Order Here
                    </Button>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
      </Container>
    </section>
  );
}
