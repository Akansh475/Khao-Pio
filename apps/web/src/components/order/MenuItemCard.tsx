import { useId, useState } from 'react';
import { AlertTriangle, Leaf, Minus, Plus, ShoppingBag } from 'lucide-react';
import type { MenuItemDto } from '@squadchoice/shared';
import { Badge, Button } from '../ui';
import './OrderComponents.css';

interface MenuItemCardProps {
  item: MenuItemDto;
  canOrder: boolean;
  busy?: boolean;
  onAddToCart?: (payload: {
    menuItemId: string;
    quantity: number;
    customizationIds: string[];
    specialInstructions: string;
  }) => void;
}

export function MenuItemCard({
  item,
  canOrder,
  busy = false,
  onAddToCart
}: MenuItemCardProps) {
  const noteId = useId();
  const [quantity, setQuantity] = useState(1);
  const [selectedCustIds, setSelectedCustIds] = useState<string[]>([]);
  const [instructions, setInstructions] = useState('');
  const [showCustomizations, setShowCustomizations] = useState(false);

  const toggleCust = (id: string) => {
    setSelectedCustIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const custDelta = item.customizations
    .filter((c) => selectedCustIds.includes(c.id))
    .reduce((sum, c) => sum + c.priceDelta, 0);

  const linePreview = (item.price + custDelta) * quantity;

  const handleAdd = () => {
    if (!onAddToCart) return;
    onAddToCart({
      menuItemId: item.id,
      quantity,
      customizationIds: selectedCustIds,
      specialInstructions: instructions.trim()
    });
    setQuantity(1);
    setSelectedCustIds([]);
    setInstructions('');
    setShowCustomizations(false);
  };

  return (
    <article
      className={`sc-menu-card ${!item.isAvailable ? 'sc-menu-card--unavailable' : ''}`.trim()}
    >
      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt={item.name}
          className="sc-menu-card__media"
          loading="lazy"
        />
      ) : null}

      <div className="sc-menu-card__body">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          {item.isDemoData ? <Badge tone="amber">Demo Item</Badge> : null}
          {item.isVegan ? (
            <Badge tone="sage">
              <Leaf size={12} aria-hidden="true" />
              Vegan
            </Badge>
          ) : item.isVegetarian ? (
            <Badge tone="sage">
              <Leaf size={12} aria-hidden="true" />
              Vegetarian
            </Badge>
          ) : (
            <Badge tone="neutral">Non-Veg</Badge>
          )}
          {!item.isAvailable ? <Badge tone="coral">Unavailable</Badge> : null}
        </div>

        <div className="sc-menu-card__header">
          <div>
            <h3 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>{item.name}</h3>
            <p style={{ margin: '0.3rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              {item.description}
            </p>
          </div>
          <span className="sc-menu-card__price">${item.price.toFixed(2)}</span>
        </div>

        {item.dietaryLabels.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {item.dietaryLabels.map((lbl) => (
              <Badge key={lbl} tone="neutral">
                {lbl}
              </Badge>
            ))}
          </div>
        ) : null}

        {item.allergens.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: 'var(--text-xs)', color: 'var(--accent-coral)' }}>
            <AlertTriangle size={13} aria-hidden="true" />
            <span>Contains: {item.allergens.join(', ')}</span>
          </div>
        ) : null}

        {canOrder && item.isAvailable ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {item.customizations.length > 0 || showCustomizations ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowCustomizations((prev) => !prev)}
                style={{ alignSelf: 'flex-start' }}
              >
                {showCustomizations ? 'Hide Options' : `Customize (${item.customizations.length} options)`}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowCustomizations(true)}
                style={{ alignSelf: 'flex-start' }}
              >
                Add Special Instructions
              </Button>
            )}

            {showCustomizations ? (
              <div className="sc-menu-card__cust">
                {item.customizations.map((cust) => (
                  <label
                    key={cust.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                      fontSize: 'var(--text-xs)',
                      cursor: 'pointer'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <input
                        type="checkbox"
                        checked={selectedCustIds.includes(cust.id)}
                        onChange={() => toggleCust(cust.id)}
                      />
                      <span>
                        <strong>{cust.groupName}:</strong> {cust.optionName}
                      </span>
                    </span>
                    <span>{cust.priceDelta > 0 ? `+$${cust.priceDelta.toFixed(2)}` : 'Free'}</span>
                  </label>
                ))}

                <div>
                  <label htmlFor={noteId} style={{ display: 'block', fontSize: 'var(--text-xs)', marginBlockEnd: '0.25rem' }}>
                    Special instructions
                  </label>
                  <input
                    id={noteId}
                    type="text"
                    className="sc-field__input"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="e.g., Sauce on the side, no onions"
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {canOrder && onAddToCart ? (
        <footer className="sc-menu-card__footer">
          <div className="sc-order-qty" aria-label={`Quantity for ${item.name}`}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!item.isAvailable || quantity <= 1}
              aria-label={`Decrease quantity of ${item.name}`}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            >
              <Minus size={14} aria-hidden="true" />
            </Button>
            <span className="sc-order-qty__val">{quantity}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!item.isAvailable || quantity >= 50}
              aria-label={`Increase quantity of ${item.name}`}
              onClick={() => setQuantity((q) => Math.min(50, q + 1))}
            >
              <Plus size={14} aria-hidden="true" />
            </Button>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!item.isAvailable || busy}
            onClick={handleAdd}
          >
            <ShoppingBag size={14} aria-hidden="true" />
            {item.isAvailable ? `Add $${linePreview.toFixed(2)}` : 'Unavailable'}
          </Button>
        </footer>
      ) : null}
    </article>
  );
}
