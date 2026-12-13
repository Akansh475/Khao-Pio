import { DEMO_PAYMENT_NOTICE } from '@squadchoice/shared';
import './PayComponents.css';

interface DemoPaymentBannerProps {
  providerId?: string;
}

export function DemoPaymentBanner({ providerId }: DemoPaymentBannerProps) {
  return (
    <aside className="sc-pay-banner" role="note" aria-label="Demo payment mode notice">
      <div className="sc-pay-banner__title">
        <span className="sc-pay-banner__pill">DEMO PAYMENT MODE</span>
        <span>{DEMO_PAYMENT_NOTICE}</span>
      </div>
      {providerId ? (
        <span className="sc-text-muted">Provider: {providerId}</span>
      ) : null}
    </aside>
  );
}
