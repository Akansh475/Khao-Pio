import { Calculator, Info } from 'lucide-react';
import type { DiningCostEstimateDto } from '@squadchoice/shared';
import { AlertBanner, Badge, Card } from '../ui';
import './DineComponents.css';

interface CostEstimateCardProps {
  estimate: DiningCostEstimateDto;
  restaurantName?: string;
}

export function CostEstimateCard({ estimate, restaurantName }: CostEstimateCardProps) {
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
          <h3 style={{ margin: 0 }}>
            Estimated Dining Cost{restaurantName ? ` — ${restaurantName}` : ''}
          </h3>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Badge tone="cobalt">Estimate Only</Badge>
          {estimate.isDemoEstimate ? <Badge tone="amber">Demo Pricing</Badge> : null}
        </div>
      </div>

      <dl className="sc-cost-rows">
        <div className="sc-cost-row">
          <dt>Estimated food cost / person</dt>
          <dd>${estimate.foodCostPerPerson.toFixed(2)}</dd>
        </div>
        <div className="sc-cost-row">
          <dt>Applicable taxes ({estimate.taxRatePercent}%)</dt>
          <dd>${estimate.taxAmountPerPerson.toFixed(2)}</dd>
        </div>
        <div className="sc-cost-row">
          <dt>Service charges ({estimate.serviceChargePercent}%)</dt>
          <dd>${estimate.serviceChargePerPerson.toFixed(2)}</dd>
        </div>
        {estimate.discountPerPerson > 0 ? (
          <div className="sc-cost-row sc-cost-row--discount">
            <dt>Offer discount ({estimate.appliedOfferTitle ?? 'Applied offer'})</dt>
            <dd>-${estimate.discountPerPerson.toFixed(2)}</dd>
          </div>
        ) : null}
        <div className="sc-cost-row sc-cost-row--total">
          <dt>Total estimated / person</dt>
          <dd>${estimate.totalEstimatedPerPerson.toFixed(2)}</dd>
        </div>
        <div className="sc-cost-row">
          <dt>Estimated group total ({estimate.partySize} guests)</dt>
          <dd style={{ fontWeight: 700 }}>${estimate.estimatedGroupTotal.toFixed(2)}</dd>
        </div>
      </dl>

      <AlertBanner tone="warning" title="Estimate & Assumptions (No Payment Settlement Yet)">
        <ul style={{ margin: '0.25rem 0 0', paddingInlineStart: '1.1rem', fontSize: 'var(--text-xs)' }}>
          {estimate.assumptions.map((item) => (
            <li key={item}>{item}</li>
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
        Actual payment splitting and settlement will happen in SquadPay (Part 6).
      </p>
    </Card>
  );
}
