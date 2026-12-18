import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Copy,
  CreditCard,
  KeyRound,
  PlusCircle,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Users,
  UtensilsCrossed
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { GroupSummaryDto } from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  Card,
  Container,
  FormField
} from '../components/ui';
import './GroupsPage.css';

export function GroupsPage() {
  const { user } = useAuth();
  const { activeGroupId, setActiveGroupId, refreshGroups } = useActiveGroup();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [groups, setGroups] = useState<GroupSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Create group state
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [maxBudget, setMaxBudget] = useState('30');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Join group state
  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const loadGroups = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await apiClient.groups.list(signal);
      const list = Array.isArray(response?.groups) ? response.groups : [];
      setGroups(list);
    } catch (err) {
      if (signal?.aborted) return;
      const message =
        err instanceof ApiClientError ? err.message : 'Unable to load your groups.';
      setLoadError(message);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadGroups(controller.signal);
    return () => controller.abort();
  }, [loadGroups]);

  const handleCreateGroup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);

    if (groupName.trim().length < 2) {
      setCreateError('Group name must be at least 2 characters.');
      return;
    }

    const parsedBudget = Number(maxBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      setCreateError('Maximum budget per person must be greater than 0.');
      return;
    }

    setCreating(true);
    try {
      const { group } = await apiClient.groups.create({
        name: groupName.trim(),
        description: groupDescription.trim(),
        maxBudgetPerPerson: parsedBudget
      });
      setActiveGroupId(group.id);
      void refreshGroups();
      notify(`Created "${group.name}"!`, 'success');
      navigate(`/groups/${group.id}`);
    } catch (err) {
      setCreateError(
        err instanceof ApiClientError ? err.message : 'Unable to create group.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleJoinGroup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setJoinError(null);

    if (inviteCode.trim().length < 4) {
      setJoinError('Please enter a valid invitation code.');
      return;
    }

    setJoining(true);
    try {
      const { group } = await apiClient.groups.join({ code: inviteCode.trim() });
      setActiveGroupId(group.id);
      void refreshGroups();
      notify(`Joined "${group.name}"!`, 'success');
      navigate(`/groups/${group.id}`);
    } catch (err) {
      setJoinError(
        err instanceof ApiClientError ? err.message : 'Unable to join with that code.'
      );
    } finally {
      setJoining(false);
    }
  };

  const copyInviteLink = async (code: string) => {
    const url = `${window.location.origin}/join/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      notify('Invitation link copied to clipboard.', 'success');
    } catch {
      notify(`Share this invite link: ${url}`, 'info');
    }
  };

  return (
    <section className="sc-groups-page" aria-labelledby="groups-title">
      <Container>
        <div className="sc-groups-header">
          <div>
            <Badge tone="coral">Squads &amp; Invitations</Badge>
            <h1 id="groups-title" style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-2)' }}>
              Your dining groups
            </h1>
            <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-1)' }}>
              Create a new squad as host or join an existing table using an invitation code.
            </p>
          </div>

          {user ? (
            <Button to="/profile" variant="secondary" size="sm">
              My Food Profile
            </Button>
          ) : null}
        </div>

        <div className="sc-groups-actions-grid">
          <Card elevated className="sc-groups-panel">
            <div>
              <h2>Create a new group</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                You will become the group host with a unique shareable invitation code.
              </p>
            </div>

            {createError ? <AlertBanner tone="error">{createError}</AlertBanner> : null}

            <form className="sc-groups-form" onSubmit={handleCreateGroup} noValidate>
              <FormField
                label="Group name"
                name="groupName"
                placeholder="Friday Dinner Crew"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                required
              />

              <FormField
                label="Group description"
                name="groupDescription"
                multiline
                optionalText="Optional"
                placeholder="Weekly neighborhood dinner with coworkers & friends"
                value={groupDescription}
                onChange={(e) => setGroupDescription(e.target.value)}
              />

              <FormField
                label="Maximum budget per person"
                name="maxBudget"
                type="number"
                min="1"
                step="1"
                inputMode="decimal"
                value={maxBudget}
                onChange={(e) => setMaxBudget(e.target.value)}
                required
              />

              <div>
                <Button type="submit" variant="primary" disabled={creating}>
                  <PlusCircle size={17} aria-hidden="true" />
                  {creating ? 'Creating group…' : 'Create group'}
                </Button>
              </div>
            </form>
          </Card>

          <Card elevated className="sc-groups-panel">
            <div>
              <h2>Join via invitation</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                Paste an invitation code shared by a group host to join as a member.
              </p>
            </div>

            {joinError ? <AlertBanner tone="error">{joinError}</AlertBanner> : null}

            <form className="sc-groups-form" onSubmit={handleJoinGroup} noValidate>
              <FormField
                label="Invitation code"
                name="inviteCode"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="SQD-XXXX-XXXX"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                required
              />

              <div>
                <Button type="submit" variant="secondary" disabled={joining}>
                  <KeyRound size={17} aria-hidden="true" />
                  {joining ? 'Joining group…' : 'Join group'}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <h2 style={{ marginBlockEnd: 'var(--space-4)' }}>Active Memberships</h2>

        {loadError ? (
          <div style={{ marginBlockEnd: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load groups">
              <p style={{ margin: '0 0 var(--space-2)' }}>{loadError}</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void loadGroups()}>
                <RefreshCw size={14} aria-hidden="true" />
                Retry
              </Button>
            </AlertBanner>
          </div>
        ) : null}

        {loading ? (
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading your groups…</p>
          </Card>
        ) : loadError && groups.length === 0 ? null : groups.length === 0 ? (
          <Card className="sc-empty-state">
            <Users size={28} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
            <h3>No groups yet</h3>
            <p style={{ color: 'var(--text-secondary)', maxInlineSize: '42ch' }}>
              Create your first group above to generate an invitation link, or enter a code from a
              friend.
            </p>
          </Card>
        ) : (
          <div className="sc-groups-list">
            {groups.map((group) => {
              const isActive = activeGroupId === group.id;
              return (
                <Card key={group.id} interactive className="sc-group-card">
                  <div className="sc-group-card__top">
                    <div className="sc-group-card__head">
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
                        <Badge tone={group.role === 'HOST' ? 'coral' : 'cobalt'}>
                          {group.role}
                        </Badge>
                        {isActive ? <Badge tone="sage">Active Squad</Badge> : null}
                      </div>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {group.memberCount} {group.memberCount === 1 ? 'member' : 'members'}
                      </span>
                    </div>

                    <div>
                      <h3>{group.name}</h3>
                      {group.description ? (
                        <p
                          style={{
                            color: 'var(--text-secondary)',
                            fontSize: 'var(--text-sm)',
                            marginBlockStart: 'var(--space-1)'
                          }}
                        >
                          {group.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="sc-group-card__meta">
                      <span>
                        Max budget: <strong>${group.maxBudgetPerPerson}</strong> / person
                      </span>
                    </div>

                    <div className="sc-group-card__host">
                      <Avatar
                        name={group.host.fullName}
                        avatarUrl={group.host.avatarUrl}
                        size="sm"
                      />
                      <span>Host: {group.host.fullName}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    <div className="sc-group-card__footer">
                      <Button
                        to={`/groups/${group.id}`}
                        variant="primary"
                        size="sm"
                        onClick={() => setActiveGroupId(group.id)}
                      >
                        Open Dashboard
                        <ArrowRight size={14} aria-hidden="true" />
                      </Button>

                      {!isActive ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setActiveGroupId(group.id);
                            notify(`Active squad switched to "${group.name}".`, 'info');
                          }}
                        >
                          Set Active
                        </Button>
                      ) : null}

                      {group.activeInvitationCode ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => copyInviteLink(group.activeInvitationCode!)}
                        >
                          <Copy size={14} aria-hidden="true" />
                          Copy Invite
                        </Button>
                      ) : null}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', paddingBlockStart: 'var(--space-2)', borderBlockStart: '1px solid var(--border-subtle)' }}>
                      <Button
                        to={`/groups/${group.id}/ai`}
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveGroupId(group.id)}
                      >
                        <Sparkles size={13} aria-hidden="true" />
                        SquadAI
                      </Button>
                      <Button
                        to={group.role === 'HOST' ? `/groups/${group.id}/dine/new` : '/dine'}
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveGroupId(group.id)}
                      >
                        <UtensilsCrossed size={13} aria-hidden="true" />
                        SquadDine
                      </Button>
                      <Button
                        to={group.role === 'HOST' ? `/groups/${group.id}/order/new` : '/order'}
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveGroupId(group.id)}
                      >
                        <ShoppingBag size={13} aria-hidden="true" />
                        SquadOrder
                      </Button>
                      <Button
                        to="/pay"
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveGroupId(group.id)}
                      >
                        <CreditCard size={13} aria-hidden="true" />
                        SquadPay
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Container>
    </section>
  );
}
