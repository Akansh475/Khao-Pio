import { useCallback, useEffect, useId, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Minus,
  Plus,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Trash2
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import type {
  GroupOrderDto,
  MenuItemDto,
  OrderAiRecommendationResultDto,
  RestaurantMenuDto
} from '@squadchoice/shared';
import { MenuItemCard } from '../components/order/MenuItemCard';
import { OrderStatusBadge } from '../components/order/OrderStatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Badge, Button, Card, Container, FormField } from '../components/ui';
import './SquadOrderPages.css';

export function OrderMenuPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useAuth();
  const { notify } = useToast();
  const vegId = useId();
  const veganId = useId();
  const availId = useId();

  const [order, setOrder] = useState<GroupOrderDto | null>(null);
  const [menu, setMenu] = useState<RestaurantMenuDto | null>(null);
  const [aiRecs, setAiRecs] = useState<OrderAiRecommendationResultDto | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatId, setSelectedCatId] = useState('');
  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [veganOnly, setVeganOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrderAndMenu = useCallback(
    async (signal?: AbortSignal) => {
      if (!orderId) return;
      setLoading(true);
      setError(null);
      try {
        const orderRes = await apiClient.order.getOrder(orderId, signal);
        setOrder(orderRes.order);
        const [menuRes, recRes] = await Promise.all([
          apiClient.order.getRestaurantMenu(orderRes.order.restaurantId, {}, signal),
          apiClient.order.getOrderRecommendations(orderId, signal).catch(() => null)
        ]);
        setMenu(menuRes.menu);
        if (recRes) setAiRecs(recRes.recommendations);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to load menu for this order.'
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOrderAndMenu(controller.signal);
    return () => controller.abort();
  }, [loadOrderAndMenu]);

  const handleAddToCart = async (payload: {
    menuItemId: string;
    quantity: number;
    customizationIds: string[];
    specialInstructions: string;
  }) => {
    if (!orderId) return;
    setBusyId(payload.menuItemId);
    try {
      const res = await apiClient.order.addCartItem(orderId, payload);
      setOrder(res.order);
      notify('Item added to your selection!', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Could not add item.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateQty = async (cartItemId: string, nextQty: number) => {
    if (!orderId) return;
    setBusyId(cartItemId);
    try {
      const res = await apiClient.order.updateCartItem(orderId, cartItemId, {
        quantity: nextQty
      });
      setOrder(res.order);
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Could not update quantity.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveItem = async (cartItemId: string) => {
    if (!orderId) return;
    setBusyId(cartItemId);
    try {
      const res = await apiClient.order.removeCartItem(orderId, cartItemId);
      setOrder(res.order);
      notify('Item removed from your cart.', 'info');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Could not remove item.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <section className="sc-order-page">
        <Container>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading restaurant menu…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !order || !menu) {
    return (
      <section className="sc-order-page">
        <Container narrow>
          <Button to={orderId ? `/order/${orderId}` : '/order'} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load order menu">
              <p style={{ margin: '0 0 var(--space-3)' }}>{error ?? 'Menu unavailable.'}</p>
              {orderId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadOrderAndMenu()}>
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

  const canOrder = order.status === 'OPEN' && !order.isDeadlinePassed;
  const myParticipant = order.participants.find((p) => p.userId === user?.id) ?? null;
  const mySubtotal = myParticipant?.individualSubtotal ?? 0;
  const budgetCap = order.maxIndividualBudget ?? myParticipant?.budgetLimit ?? null;
  const budgetPct =
    budgetCap !== null && budgetCap > 0
      ? Math.min(100, Math.round((mySubtotal / budgetCap) * 100))
      : null;

  const q = searchQuery.trim().toLowerCase();
  const visibleCategories = menu.categories
    .filter((cat) => !selectedCatId || cat.id === selectedCatId)
    .map((cat) => ({
      ...cat,
      items: cat.items.filter((item) => {
        if (q && !`${item.name} ${item.description}`.toLowerCase().includes(q)) return false;
        if (vegetarianOnly && !item.isVegetarian) return false;
        if (veganOnly && !item.isVegan) return false;
        if (availableOnly && !item.isAvailable) return false;
        return true;
      })
    }))
    .filter((cat) => cat.items.length > 0);

  const menuItemsById = new Map<string, MenuItemDto>(
    menu.categories.flatMap((cat) => cat.items.map((item) => [item.id, item] as const))
  );

  const renderRecommendationAction = (menuItemId: string) => {
    const item = menuItemsById.get(menuItemId);
    const hasRequiredCustomization =
      item?.customizations.some((c) => c.isRequired && c.isAvailable) ?? false;
    const canQuickAdd =
      canOrder && Boolean(item?.isAvailable) && !hasRequiredCustomization;

    return (
      <span style={{ display: 'inline-flex', gap: '0.35rem', marginInlineStart: '0.5rem' }}>
        {canQuickAdd ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busyId === menuItemId}
            onClick={() =>
              void handleAddToCart({
                menuItemId,
                quantity: 1,
                customizationIds: [],
                specialInstructions: ''
              })
            }
          >
            {busyId === menuItemId ? 'Adding…' : 'Quick Add'}
          </Button>
        ) : null}
        <a
          href={`#menu-item-${menuItemId}`}
          style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--accent-primary)' }}
        >
          View
        </a>
      </span>
    );
  };

  return (
    <section className="sc-order-page" aria-labelledby="order-menu-heading">
      <Container>
        <div className="sc-order-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={`/order/${order.id}`} variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to {order.title}
            </Button>
            <Button to={`/groups/${order.groupId}`} variant="ghost" size="sm">
              {order.groupName}
            </Button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <OrderStatusBadge status={order.status} />
            <Button to={`/order/${order.id}/cart`} variant="primary" size="sm">
              <ShoppingCart size={15} aria-hidden="true" />
              Shared Cart (${order.costBreakdown.itemSubtotal.toFixed(2)})
            </Button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <Card elevated className="sc-order-hero">
            <div className="sc-order-hero__header">
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <Badge tone={menu.isDemoData ? 'amber' : 'sage'}>
                    {menu.isDemoData ? 'Demo Restaurant & Menu' : 'Live Menu'}
                  </Badge>
                  <Badge tone="neutral">{order.restaurant.cuisine}</Badge>
                </div>
                <h1 id="order-menu-heading" style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-2)' }}>
                  {order.restaurant.name} — Menu
                </h1>
                <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)' }}>
                  <Clock size={14} aria-hidden="true" style={{ verticalAlign: 'text-bottom', marginInlineEnd: '0.35rem' }} />
                  Deadline: {new Date(order.orderDeadline).toLocaleString()}
                </p>
              </div>
            </div>

            {!canOrder ? (
              <AlertBanner tone="warning" title="Ordering Closed for This Group Order">
                {order.isDeadlinePassed
                  ? 'The ordering deadline has passed. Selections can no longer be modified.'
                  : `Order status is ${order.status}. Menu browsing is read-only.`}
              </AlertBanner>
            ) : null}

            <div style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface-muted)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-2)', marginBlockEnd: '0.35rem' }}>
                <strong>Your Individual Subtotal: ${mySubtotal.toFixed(2)}</strong>
                {budgetCap !== null ? (
                  <span style={{ fontSize: 'var(--text-sm)', color: mySubtotal > budgetCap ? 'var(--accent-coral)' : 'var(--text-secondary)' }}>
                    Budget Cap: ${budgetCap.toFixed(2)} ({budgetPct}% used)
                  </span>
                ) : (
                  <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                    No individual budget cap set
                  </span>
                )}
              </div>
              {budgetPct !== null ? (
                <div className="sc-order-budget-bar">
                  <div
                    className={`sc-order-budget-fill ${mySubtotal > (budgetCap ?? 0) ? 'sc-order-budget-fill--over' : ''}`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              ) : null}
            </div>
          </Card>

          {myParticipant && myParticipant.items.length > 0 ? (
            <Card elevated style={{ gap: 'var(--space-3)' }}>
              <h2 style={{ margin: 0 }}>Your Current Selections ({myParticipant.items.length})</h2>
              {myParticipant.items.map((ci) => (
                <div key={ci.id} className="sc-order-cart-row">
                  <div>
                    <strong>{ci.itemName}</strong>
                    <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      ${ci.unitPrice.toFixed(2)}
                      {ci.customizationTotal > 0 ? ` + $${ci.customizationTotal.toFixed(2)} options` : ''}
                      {ci.customizations.length > 0
                        ? ` (${ci.customizations.map((c) => c.optionName).join(', ')})`
                        : ''}
                      {ci.specialInstructions ? ` • Note: ${ci.specialInstructions}` : ''}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <span style={{ fontWeight: 700 }}>${ci.lineTotal.toFixed(2)}</span>
                    {canOrder ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busyId === ci.id || ci.quantity <= 1}
                          aria-label={`Decrease quantity for ${ci.itemName}`}
                          onClick={() => void handleUpdateQty(ci.id, ci.quantity - 1)}
                        >
                          <Minus size={13} aria-hidden="true" />
                        </Button>
                        <span>{ci.quantity}</span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busyId === ci.id}
                          aria-label={`Increase quantity for ${ci.itemName}`}
                          onClick={() => void handleUpdateQty(ci.id, ci.quantity + 1)}
                        >
                          <Plus size={13} aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busyId === ci.id}
                          aria-label={`Remove ${ci.itemName}`}
                          onClick={() => void handleRemoveItem(ci.id)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </Card>
          ) : null}

          {aiRecs && (aiRecs.personalMenuItems.length > 0 || aiRecs.groupSafeMenuItems.length > 0) ? (
            <Card elevated style={{ gap: 'var(--space-3)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <Sparkles size={18} aria-hidden="true" />
                  <h2 style={{ margin: 0 }}>SquadAI Menu Recommendations</h2>
                </div>
                <Badge tone="sage">{aiRecs.providerLabel}</Badge>
              </div>
              {aiRecs.fallbackReason ? (
                <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  {aiRecs.fallbackReason}
                </p>
              ) : null}
              <div className="sc-order-grid-2">
                <div>
                  <h3 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-base)' }}>
                    Best Matches for You
                  </h3>
                  <ul style={{ margin: 0, paddingInlineStart: '1.1rem', fontSize: 'var(--text-sm)' }}>
                    {aiRecs.personalMenuItems.slice(0, 3).map((rec) => (
                      <li key={rec.menuItemId} style={{ marginBlockEnd: '0.4rem' }}>
                        <strong>{rec.menuItemName}</strong> (${rec.price.toFixed(2)} •{' '}
                        {rec.compatibilityScore}% match) — {rec.reasons[0]}
                        {renderRecommendationAction(rec.menuItemId)}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-base)' }}>
                    Allergen &amp; Diet-Safe for Whole Group
                  </h3>
                  {aiRecs.groupSafeMenuItems.length > 0 ? (
                    <ul style={{ margin: 0, paddingInlineStart: '1.1rem', fontSize: 'var(--text-sm)' }}>
                      {aiRecs.groupSafeMenuItems.slice(0, 3).map((rec) => (
                        <li key={rec.menuItemId} style={{ marginBlockEnd: '0.4rem' }}>
                          <strong>{rec.menuItemName}</strong> (${rec.price.toFixed(2)}) —{' '}
                          {rec.reasons[0]}
                          {renderRecommendationAction(rec.menuItemId)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                      No single dish satisfies every strict group constraint simultaneously; pick
                      individual safe items from the menu below.
                    </p>
                  )}
                </div>
              </div>
            </Card>
          ) : null}

          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div className="sc-order-tabs" role="tablist" aria-label="Menu categories">
              <Button
                type="button"
                size="sm"
                variant={selectedCatId === '' ? 'primary' : 'secondary'}
                onClick={() => setSelectedCatId('')}
              >
                All Categories
              </Button>
              {menu.categories.map((cat) => (
                <Button
                  key={cat.id}
                  type="button"
                  size="sm"
                  variant={selectedCatId === cat.id ? 'primary' : 'secondary'}
                  onClick={() => setSelectedCatId(cat.id)}
                >
                  {cat.name}
                </Button>
              ))}
            </div>

            <div className="sc-order-filters">
              <FormField
                label="Search menu items"
                name="menuSearch"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g., falafel, curry, salad"
              />

              <label htmlFor={vegId} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                <input
                  id={vegId}
                  type="checkbox"
                  checked={vegetarianOnly}
                  onChange={(e) => setVegetarianOnly(e.target.checked)}
                />
                Vegetarian only
              </label>

              <label htmlFor={veganId} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                <input
                  id={veganId}
                  type="checkbox"
                  checked={veganOnly}
                  onChange={(e) => setVeganOnly(e.target.checked)}
                />
                Vegan only
              </label>

              <label htmlFor={availId} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                <input
                  id={availId}
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                />
                Available only
              </label>
            </div>
          </Card>

          {visibleCategories.length === 0 ? (
            <Card>
              <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                No menu items match the active search or dietary filters.
              </p>
            </Card>
          ) : (
            visibleCategories.map((cat) => (
              <section key={cat.id} aria-labelledby={`cat-${cat.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <div>
                  <h2 id={`cat-${cat.id}`} style={{ margin: 0 }}>{cat.name}</h2>
                  {cat.description ? (
                    <p style={{ margin: '0.2rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                      {cat.description}
                    </p>
                  ) : null}
                </div>
                <div className="sc-order-menu-grid">
                  {cat.items.map((item) => (
                    <div key={item.id} id={`menu-item-${item.id}`}>
                      <MenuItemCard
                        item={item}
                        canOrder={canOrder}
                        busy={busyId === item.id}
                        onAddToCart={(payload) => void handleAddToCart(payload)}
                      />
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </Container>
    </section>
  );
}
