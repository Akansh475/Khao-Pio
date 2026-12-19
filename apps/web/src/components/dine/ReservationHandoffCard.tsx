import { Copy, ExternalLink, Globe, Phone, ShieldAlert } from 'lucide-react';
import type { DiningHandoffStatus, RestaurantDto } from '@squadchoice/shared';
import { AlertBanner, Badge, Button, Card } from '../ui';
import './DineComponents.css';

interface ReservationHandoffCardProps {
  restaurant: RestaurantDto;
  handoffStatus?: DiningHandoffStatus;
  handoffOpenedAt?: string | null;
  busy?: boolean;
  onHandoffAction?: (action: 'external_link_opened' | 'contact_copied') => void;
  onCopyContact?: (text: string) => void;
}

function getSafeExternalHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return /^https?:\/\/.+/i.test(trimmed) ? trimmed : null;
}

export function ReservationHandoffCard({
  restaurant,
  handoffStatus = 'NOT_STARTED',
  handoffOpenedAt = null,
  busy = false,
  onHandoffAction,
  onCopyContact
}: ReservationHandoffCardProps) {
  const { reservationHandoff } = restaurant;

  const handleExternalClick = () => {
    if (onHandoffAction) {
      onHandoffAction('external_link_opened');
    }
  };

  const handleCopyDetails = () => {
    const summary = [
      restaurant.name,
      restaurant.address,
      reservationHandoff.phone ? `Phone: ${reservationHandoff.phone}` : null,
      reservationHandoff.websiteUrl ? `Website: ${reservationHandoff.websiteUrl}` : null
    ]
      .filter(Boolean)
      .join(' • ');

    if (onCopyContact) {
      onCopyContact(summary);
    }
    if (onHandoffAction) {
      onHandoffAction('contact_copied');
    }
  };

  return (
    <Card elevated className="sc-handoff-box">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-2)'
        }}
      >
        <h3 style={{ margin: 0 }}>External Reservation Handoff</h3>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          {handoffStatus !== 'NOT_STARTED' ? (
            <Badge tone="sage">Handoff Initiated (External)</Badge>
          ) : (
            <Badge tone="amber">External Action Required</Badge>
          )}
        </div>
      </div>

      <AlertBanner tone="warning" title="Completed Externally — No Automatic Confirmation">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)' }}>
          <ShieldAlert size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>
            {reservationHandoff.handoffNotice}{' '}
            {handoffOpenedAt
              ? `Last handoff recorded at ${new Date(handoffOpenedAt).toLocaleString()}.`
              : ''}
          </span>
        </div>
      </AlertBanner>

      <div className="sc-handoff-meta">
        <div className="sc-handoff-detail">
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Address</span>
          <strong>{restaurant.address}</strong>
        </div>

        {reservationHandoff.phone ? (
          <div className="sc-handoff-detail">
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Phone</span>
            <strong style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Phone size={14} aria-hidden="true" />
              {reservationHandoff.phone}
            </strong>
          </div>
        ) : null}

        {getSafeExternalHttpUrl(reservationHandoff.websiteUrl) ? (
          <div className="sc-handoff-detail">
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Website</span>
            <a
              href={getSafeExternalHttpUrl(reservationHandoff.websiteUrl)!}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontWeight: 600,
                color: 'var(--accent-cobalt)'
              }}
            >
              <Globe size={14} aria-hidden="true" />
              Visit Venue Website
            </a>
          </div>
        ) : null}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        {reservationHandoff.supportsExternalBooking &&
        getSafeExternalHttpUrl(reservationHandoff.bookingUrl) ? (
          <a
            href={getSafeExternalHttpUrl(reservationHandoff.bookingUrl)!}
            target="_blank"
            rel="noopener noreferrer"
            className="sc-button sc-button--primary sc-button--md"
            onClick={handleExternalClick}
          >
            <ExternalLink size={16} aria-hidden="true" />
            Proceed to External Booking ({reservationHandoff.bookingProviderName ?? 'Partner'})
          </a>
        ) : null}

        <Button
          type="button"
          variant={reservationHandoff.supportsExternalBooking ? 'secondary' : 'primary'}
          disabled={busy}
          onClick={handleCopyDetails}
        >
          <Copy size={16} aria-hidden="true" />
          {reservationHandoff.supportsExternalBooking
            ? 'Copy Venue Contact Details'
            : 'Copy Contact & Mark Handoff'}
        </Button>
      </div>
    </Card>
  );
}
