import { ArrowLeft } from 'lucide-react';
import { Badge, Button, Card, Container } from '../components/ui';
import './NotFoundPage.css';

export function NotFoundPage() {
  return (
    <section className="sc-not-found" aria-labelledby="not-found-title">
      <Container>
        <Card elevated className="sc-not-found__card">
          <Badge tone="amber">404 • Route Not Found</Badge>
          <h1 id="not-found-title">This table isn&apos;t set yet</h1>
          <p className="sc-not-found__desc">
            The page you requested does not exist on SquadChoice. Head back to the overview to
            explore our four core pillars.
          </p>
          <Button to="/" variant="primary">
            <ArrowLeft size={16} aria-hidden="true" />
            Return to Home
          </Button>
        </Card>
      </Container>
    </section>
  );
}
