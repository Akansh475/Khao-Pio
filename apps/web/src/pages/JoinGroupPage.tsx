import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, RefreshCw } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import type { InvitationPreviewDto } from '@squadchoice/shared';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Container,
  FormField
} from '../components/ui';
import './JoinGroupPage.css';

export function JoinGroupPage() {
  const { code: routeCode } = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const { setActiveGroupId, refreshGroups } = useActiveGroup();
  const { notify } = useToast();

  const [codeInput, setCodeInput] = useState((routeCode ?? '').toUpperCase());
  const [preview, setPreview] = useState<InvitationPreviewDto | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(Boolean(routeCode));
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPreview = useCallback(
    async (signal?: AbortSignal) => {
      if (!routeCode) {
        setLoadingPreview(false);
        setPreview(null);
        return;
      }
      setLoadingPreview(true);
      setError(null);
      try {
        const res = await apiClient.invitations.preview(routeCode, signal);
        setPreview(res.invitation);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setPreview(null);
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to load invitation details.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoadingPreview(false);
        }
      }
    },
    [routeCode]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPreview(controller.signal);
    return () => controller.abort();
  }, [loadPreview]);

  const handleJoin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetCode = (routeCode ?? codeInput).trim();
    if (targetCode.length < 4) {
      setError('Please enter a valid invitation code.');
      return;
    }

    setError(null);
    setJoining(true);
    try {
      const { group } = await apiClient.groups.join({ code: targetCode });
      setActiveGroupId(group.id);
      void refreshGroups();
      notify(`Joined "${group.name}"!`, 'success');
      navigate(`/groups/${group.id}`, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to join this group.'
      );
    } finally {
      setJoining(false);
    }
  };

  return (
    <section className="sc-join-page" aria-labelledby="join-title">
      <Container narrow>
        <div style={{ marginBlockEnd: 'var(--space-4)' }}>
          <Button to="/groups" variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Groups
          </Button>
        </div>

        <Card elevated className="sc-join-card">
          <div>
            <Badge tone="sage">Group Invitation</Badge>
            <h1 id="join-title" style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-2)' }}>
              Join a SquadChoice group
            </h1>
          </div>

          {error ? (
            <AlertBanner tone="error">
              <p style={{ margin: routeCode ? '0 0 var(--space-2)' : 0 }}>{error}</p>
              {routeCode ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadPreview()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </Button>
              ) : null}
            </AlertBanner>
          ) : null}

          {loadingPreview ? (
            <p style={{ color: 'var(--text-secondary)' }}>Checking invitation code…</p>
          ) : preview ? (
            <div className="sc-join-preview">
              <h2>{preview.groupName}</h2>
              {preview.groupDescription ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                  {preview.groupDescription}
                </p>
              ) : null}
              <div className="sc-join-meta">
                <span>
                  Host: <strong>{preview.hostName}</strong>
                </span>
                <span>
                  Budget cap: <strong>${preview.maxBudgetPerPerson}</strong> / person
                </span>
                <span>
                  Members: <strong>{preview.memberCount}</strong>
                </span>
              </div>
            </div>
          ) : null}

          {preview?.alreadyMember ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
              <AlertBanner tone="warning">
                You are already a member of this group.
              </AlertBanner>
              <Button to={`/groups/${preview.groupId}`} variant="primary">
                Open Group Dashboard
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <form
              onSubmit={handleJoin}
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
              noValidate
            >
              {!routeCode ? (
                <FormField
                  label="Invitation code"
                  name="code"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="SQD-XXXX-XXXX"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  required
                />
              ) : null}

              <div>
                <Button type="submit" variant="primary" size="lg" disabled={joining}>
                  <KeyRound size={18} aria-hidden="true" />
                  {joining ? 'Joining group…' : 'Join Group'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      </Container>
    </section>
  );
}
