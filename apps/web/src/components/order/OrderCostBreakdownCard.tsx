import { Calculator, Info } from 'lucide-react';
import type { OrderCostBreakdownDto } from '@squadchoice/shared';
import { AlertBanner, Badge, Card } from '../ui';
import '../dine/DineComponents.css';

export function OrderCostBreakdownCard({
  breakdown
}: {
  breakdown: OrderCostBreakdownDto;
}) {
  return (
    <Card elevated className="sc-cost-box">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-2)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Calculator size={18} aria-hidden="true" />
          <h3 style={{ margin: 0 }}>Group Order Cost Breakdown</h3>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Badge tone="cobalt">Estimate Only</Badge>
          {breakdown.isDemoEstimate ? <Badge tone="amber">Demo Pricing</Badge> : null}
        </div>
      </div>

      <dl className="sc-cost-rows">
        <div className="sc-cost-row">
          <dt>Consolidated item subtotal ({breakdown.participantCount} participants)</dt>
          <dd>${breakdown.itemSubtotal.toFixed(2)}</dd>
        </div>
        <div className="sc-cost-row">
          <dt>Estimated taxes</dt>
          <dd>${breakdown.estimatedTax.toFixed(2)}</dd>
        </div>
        <div className="sc-cost-row">
          <dt>Estimated delivery fee (shared once per order)</dt>
          <dd>${breakdown.estimatedDeliveryFee.toFixed(2)}</dd>
        </div>
        <div className="sc-cost-row">
          <dt>Packaging fee (shared once per order)</dt>
          <dd>${breakdown.packagingFee.toFixed(2)}</dd>
        </div>
        {breakdown.discountAmount > 0 ? (
          <div className="sc-cost-row sc-cost-row--discount">
            <dt>Applied offer discount</dt>
            <dd>-${breakdown.discountAmount.toFixed(2)}</dd>
          </div>
        ) : null}
        <div className="sc-cost-row sc-cost-row--total">
          <dt>Final estimated group total</dt>
          <dd>${breakdown.finalEstimatedTotal.toFixed(2)}</dd>
        </div>
      </dl>

      <AlertBanner tone="warning" title="Estimates & Assumptions (No Payment Settlement)">
        <ul style={{ margin: '0.25rem 0 0', paddingInlineStart: '1.1rem', fontSize: 'var(--text-xs)' }}>
          {breakdown.assumptions.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </AlertBanner>

      <p
        style={{
          margin: 0,
          fontSize: 'var(--text-xs)',
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem'
        }}
      >
        <Info size={14} aria-hidden="true" />
        Per-person settlement &amp; payment splitting belong to SquadPay (Part 6).
      </p>
    </Card>
  );
}
