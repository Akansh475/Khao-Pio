import { Clock, Leaf, MapPin, Star, Tag } from 'lucide-react';
import type { RestaurantDto } from '@squadchoice/shared';
import { Badge, Button } from '../ui';
import './DineComponents.css';

interface RestaurantCardProps {
  restaurant: RestaurantDto;
  detailTo?: string;
  actionLabel?: string;
  onAction?: (restaurant: RestaurantDto) => void;
}

export function RestaurantCard({
  restaurant,
  detailTo,
  actionLabel,
  onAction
}: RestaurantCardProps) {
  return (
    <article className="sc-restaurant-card">
      {restaurant.images[0] ? (
        <img
          src={restaurant.images[0]}
          alt={`${restaurant.name} dining preview`}
          className="sc-restaurant-card__media"
          loading="lazy"
        />
      ) : null}

      <div className="sc-restaurant-card__body">
        <div className="sc-restaurant-card__badges">
          <Badge tone={restaurant.isDemoData ? 'amber' : 'sage'}>
            {restaurant.isDemoData ? 'Demo Venue' : 'Live API'}
          </Badge>
          <Badge tone="coral">{restaurant.cuisine}</Badge>
          <Badge tone="neutral">
            {restaurant.priceTier} • ~${restaurant.estimatedPricePerPerson}/person
          </Badge>
          {restaurant.dietaryCompatibility.vegetarianFriendlyVerified ? (
            <Badge tone="sage">
              <Leaf size={12} aria-hidden="true" />
              Veg-Friendly
            </Badge>
          ) : null}
        </div>

        <div>
          <h3 style={{ fontSize: 'var(--text-xl)', margin: 0 }}>{restaurant.name}</h3>
          <p
            style={{
              marginBlockStart: 'var(--space-2)',
              color: 'var(--text-secondary)',
              fontSize: 'var(--text-sm)'
            }}
          >
            {restaurant.description}
          </p>
        </div>

        <div className="sc-restaurant-card__meta">
          <span className="sc-restaurant-card__meta-item">
            <MapPin size={14} aria-hidden="true" />
            {restaurant.locationArea}
            {restaurant.distanceKm !== null ? ` • ${restaurant.distanceKm} km` : ''}
          </span>

          {restaurant.rating !== null ? (
            <span className="sc-restaurant-card__meta-item">
              <Star size={14} aria-hidden="true" />
              {restaurant.rating.toFixed(1)}
              {restaurant.reviewCount !== null ? ` (${restaurant.reviewCount})` : ''}
            </span>
          ) : null}

          {restaurant.openingHours ? (
            <span className="sc-restaurant-card__meta-item">
              <Clock size={14} aria-hidden="true" />
              {restaurant.openingHours}
            </span>
          ) : null}
        </div>

        {restaurant.offers.length > 0 ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              padding: 'var(--space-2) var(--space-3)',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-amber-bg)',
              color: 'var(--text-primary)',
              fontSize: 'var(--text-xs)',
              fontWeight: 600
            }}
          >
            <Tag size={14} aria-hidden="true" />
            <span>{restaurant.offers[0].title}</span>
          </div>
        ) : null}
      </div>

      <footer className="sc-restaurant-card__footer">
        <Button
          to={detailTo ?? `/dine/restaurants/${encodeURIComponent(restaurant.id)}`}
          variant="secondary"
          size="sm"
        >
          View Details
        </Button>

        {actionLabel && onAction ? (
          <Button type="button" variant="primary" size="sm" onClick={() => onAction(restaurant)}>
            {actionLabel}
          </Button>
        ) : null}
      </footer>
    </article>
  );
}
