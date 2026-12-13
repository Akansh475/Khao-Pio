import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Ban,
  Copy,
  Link2,
  LogOut,
  RefreshCw,
  Save,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserMinus,
  UtensilsCrossed,
  Vote
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import type { GroupDetailDto } from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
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
import './GroupDashboardPage.css';

export function GroupDashboardPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Host settings form state
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editBudget, setEditBudget] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Action busy state
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);
  const [confirmDisband, setConfirmDisband] = useState(false);

  const syncFormFields = (detail: GroupDetailDto) => {
    setEditName(detail.name);
    setEditDescription(detail.description);
    setEditBudget(String(detail.maxBudgetPerPerson));
  };

  const loadGroup = useCallback(
    async (signal?: AbortSignal) => {
      if (!groupId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.groups.getDetail(groupId, signal);
        setGroup(res.group);
        syncFormFields(res.group);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to load group dashboard.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [groupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadGroup(controller.signal);
    return () => controller.abort();
  }, [loadGroup]);

  const activeInvitations = group?.invitations.filter((inv) => inv.isActive) ?? [];
  const primaryInvite = activeInvitations[0] ?? null;

  const copyText = async (value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value);
      notify(successMessage, 'success');
    } catch {
      notify(value, 'info');
    }
  };

  const handleSaveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!group) return;
    setSettingsError(null);

    if (editName.trim().length < 2) {
      setSettingsError('Group name must be at least 2 characters.');
      return;
    }

    const parsedBudget = Number(editBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      setSettingsError('Max budget per person must be greater than 0.');
      return;
    }

    setSavingSettings(true);
    try {
      const res = await apiClient.groups.update(group.id, {
        name: editName.trim(),
        description: editDescription.trim(),
        maxBudgetPerPerson: parsedBudget
      });
      setGroup(res.group);
      syncFormFields(res.group);
      notify('Group settings updated.', 'success');
    } catch (err) {
      setSettingsError(
        err instanceof ApiClientError ? err.message : 'Unable to update group settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleGenerateInvitation = async () => {
    if (!group) return;
    setBusyAction('new-invite');
    try {
      await apiClient.groups.createInvitation(group.id, {});
      await loadGroup();
      notify('New invitation code generated.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Could not generate invitation.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!group) return;
    setBusyAction(`revoke-${invitationId}`);
    try {
      await apiClient.groups.revokeInvitation(group.id, invitationId);
      await loadGroup();
      notify('Invitation code revoked.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Could not revoke invitation.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveMember = async (memberUserId: string) => {
    if (!group) return;
    setBusyAction(`remove-${memberUserId}`);
    try {
      const res = await apiClient.groups.removeMember(group.id, memberUserId);
      setGroup(res.group);
      setConfirmRemoveUserId(null);
      notify('Member removed from group.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Could not remove member.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveGroup = async () => {
    if (!group) return;
    setBusyAction('leave');
    try {
      const result = await apiClient.groups.leave(group.id);
      notify(
        result.groupDeleted ? 'Group disbanded.' : `You left "${group.name}".`,
        'info'
      );
      navigate('/groups', { replace: true });
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to leave this group.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisbandGroup = async () => {
    if (!group) return;
    setBusyAction('disband');
    try {
      await apiClient.groups.delete(group.id);
      notify(`"${group.name}" has been disbanded.`, 'info');
      navigate('/groups', { replace: true });
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to disband group.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <section className="sc-dashboard">
        <Container>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading group dashboard…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !group) {
    return (
      <section className="sc-dashboard">
        <Container narrow>
          <div style={{ marginBlockEnd: 'var(--space-4)' }}>
            <Button to="/groups" variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to Groups
            </Button>
          </div>
          <AlertBanner tone="error" title="Group unavailable">
            {error ?? 'Could not load this group.'}
          </AlertBanner>
        </Container>
      </section>
    );
  }

  const isHost = group.currentUserRole === 'HOST';

  return (
    <section className="sc-dashboard" aria-labelledby="group-dashboard-title">
      <Container>
        <div className="sc-dashboard__top-bar">
          <Button to="/groups" variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            All Groups
          </Button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            {isHost ? (
              <Button to={`/groups/${group.id}/dine/new`} variant="primary" size="sm">
                <UtensilsCrossed size={15} aria-hidden="true" />
                Plan SquadDine
              </Button>
            ) : (
              <Button to="/dine" variant="secondary" size="sm">
                <UtensilsCrossed size={15} aria-hidden="true" />
                SquadDine
              </Button>
            )}
            <Button
              to={isHost ? `/groups/${group.id}/order/new` : '/order'}
              variant="secondary"
              size="sm"
            >
              <ShoppingBag size={15} aria-hidden="true" />
              SquadOrder
            </Button>
            <Button to={`/groups/${group.id}/ai`} variant={isHost ? 'secondary' : 'primary'} size="sm">
              <Sparkles size={15} aria-hidden="true" />
              SquadAI Decision
            </Button>
            <Button to={`/groups/${group.id}/preferences`} variant="secondary" size="sm">
              <SlidersHorizontal size={15} aria-hidden="true" />
              Group Preferences
            </Button>
            <Button to={`/groups/${group.id}/voting`} variant="secondary" size="sm">
              <Vote size={15} aria-hidden="true" />
              Voting
            </Button>
            <Button to="/profile" variant="ghost" size="sm">
              My Profile
            </Button>
            {!isHost || group.memberCount === 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busyAction === 'leave'}
                onClick={handleLeaveGroup}
              >
                <LogOut size={15} aria-hidden="true" />
                {busyAction === 'leave' ? 'Leaving…' : 'Leave Group'}
              </Button>
            ) : null}
          </div>
        </div>

        <Card elevated className="sc-dashboard__hero-card">
          <div className="sc-dashboard__title-row">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <Badge tone={isHost ? 'coral' : 'cobalt'}>Role: {group.currentUserRole}</Badge>
                <Badge tone="neutral">
                  {group.memberCount} {group.memberCount === 1 ? 'Member' : 'Members'}
                </Badge>
              </div>
              <h1
                id="group-dashboard-title"
                style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-3)' }}
              >
                {group.name}
              </h1>
              {group.description ? (
                <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-2)', maxInlineSize: '65ch' }}>
                  {group.description}
                </p>
              ) : null}
            </div>

            <div className="sc-avatar-stack" aria-label="Group member avatars">
              {group.members.map((member) => (
                <Avatar
                  key={member.userId}
                  name={member.profile.fullName}
                  avatarUrl={member.profile.avatarUrl}
                  size="md"
                />
              ))}
            </div>
          </div>

          <div className="sc-dashboard__stats">
            <div className="sc-stat-box">
              <span className="sc-stat-box__label">Max Budget / Person</span>
              <span className="sc-stat-box__value">${group.maxBudgetPerPerson}</span>
            </div>

            <div className="sc-stat-box">
              <span className="sc-stat-box__label">Group Host</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBlockStart: '0.25rem' }}>
                <Avatar
                  name={group.host.fullName}
                  avatarUrl={group.host.avatarUrl}
                  size="sm"
                />
                <span style={{ fontWeight: 700 }}>{group.host.fullName}</span>
              </div>
            </div>

            <div className="sc-stat-box">
              <span className="sc-stat-box__label">Total Members</span>
              <span className="sc-stat-box__value">{group.memberCount}</span>
            </div>
          </div>
        </Card>

        <div className="sc-dashboard__grid">
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
              <div>
                <h2>Group Invitations</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                  Share the code or invitation link so friends can join this squad.
                </p>
              </div>
              {isHost ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busyAction === 'new-invite'}
                  onClick={handleGenerateInvitation}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {busyAction === 'new-invite' ? 'Generating…' : 'New Code'}
                </Button>
              ) : null}
            </div>

            {primaryInvite ? (
              <div className="sc-invite-box">
                <div>
                  <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    Active Invitation Code
                  </span>
                  <span className="sc-invite-code">{primaryInvite.code}</span>
                </div>

                <div className="sc-invite-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => copyText(primaryInvite.code, 'Invitation code copied.')}
                  >
                    <Copy size={14} aria-hidden="true" />
                    Copy Code
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      copyText(
                        `${window.location.origin}/join/${primaryInvite.code}`,
                        'Invitation link copied to clipboard.'
                      )
                    }
                  >
                    <Link2 size={14} aria-hidden="true" />
                    Copy Invite Link
                  </Button>
                </div>
              </div>
            ) : (
              <AlertBanner tone="warning">
                No active invitation codes right now.{' '}
                {isHost ? 'Generate a new code to invite members.' : 'Ask the host for a new code.'}
              </AlertBanner>
            )}

            {group.invitations.length > 0 ? (
              <div className="sc-invite-history">
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-muted)' }}>
                  Invitation Codes ({group.invitations.length})
                </span>
                {group.invitations.map((inv) => (
                  <div key={inv.id} className="sc-invite-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <code style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{inv.code}</code>
                      <Badge tone={inv.isActive ? 'sage' : 'neutral'}>
                        {inv.isActive ? 'Active' : 'Revoked'}
                      </Badge>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {inv.usesCount} {inv.usesCount === 1 ? 'join' : 'joins'}
                      </span>
                    </div>

                    {isHost && inv.isActive ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyAction === `revoke-${inv.id}`}
                        onClick={() => handleRevokeInvitation(inv.id)}
                      >
                        <Ban size={13} aria-hidden="true" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </Card>

          {isHost ? (
            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <Settings size={18} aria-hidden="true" />
                <h2>Host Settings</h2>
              </div>

              {settingsError ? <AlertBanner tone="error">{settingsError}</AlertBanner> : null}

              <form
                onSubmit={handleSaveSettings}
                style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
                noValidate
              >
                <FormField
                  label="Group name"
                  name="editGroupName"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />

                <FormField
                  label="Description"
                  name="editGroupDescription"
                  multiline
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />

                <FormField
                  label="Max budget per person"
                  name="editGroupBudget"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="decimal"
                  value={editBudget}
                  onChange={(e) => setEditBudget(e.target.value)}
                  required
                />

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-3)', marginBlockStart: 'var(--space-2)' }}>
                  <Button type="submit" variant="primary" size="sm" disabled={savingSettings}>
                    <Save size={15} aria-hidden="true" />
                    {savingSettings ? 'Saving…' : 'Save Settings'}
                  </Button>

                  {!confirmDisband ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDisband(true)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Disband Group
                    </Button>
                  ) : (
                    <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmDisband(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busyAction === 'disband'}
                        onClick={handleDisbandGroup}
                      >
                        Confirm Disband
                      </Button>
                    </div>
                  )}
                </div>
              </form>
            </Card>
          ) : (
            <Card elevated style={{ gap: 'var(--space-3)' }}>
              <h2>Member Permissions</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                You joined this group as a <strong>MEMBER</strong>. You can view group details,
                share active invitations, update your own food preferences in your profile, or leave
                the group anytime.
              </p>
              <div>
                <Button to="/profile" variant="secondary" size="sm">
                  Edit My Preferences
                </Button>
              </div>
            </Card>
          )}
        </div>

        <h2 style={{ marginBlockEnd: 'var(--space-4)' }}>
          Members &amp; Individual Preferences ({group.memberCount})
        </h2>

        <div className="sc-members-grid">
          {group.members.map((member) => {
            const isSelf = member.userId === user?.id;
            const canRemove = isHost && member.role === 'MEMBER' && !isSelf;

            return (
              <Card key={member.userId} className="sc-member-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <div className="sc-member-card__header">
                    <div className="sc-member-card__identity">
                      <Avatar
                        name={member.profile.fullName}
                        avatarUrl={member.profile.avatarUrl}
                        size="md"
                      />
                      <div>
                        <strong style={{ display: 'block' }}>
                          {member.profile.fullName} {isSelf ? '(You)' : ''}
                        </strong>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {member.profile.foodBudget !== null
                            ? `Personal budget: $${member.profile.foodBudget}`
                            : 'Personal budget: flexible'}
                        </span>
                      </div>
                    </div>

                    <Badge tone={member.role === 'HOST' ? 'coral' : 'cobalt'}>
                      {member.role}
                    </Badge>
                  </div>

                  <div className="sc-member-card__prefs">
                    <div className="sc-pref-group">
                      <span className="sc-pref-group__label">Dietary Preferences</span>
                      <div className="sc-pref-pills">
                        {member.profile.dietaryPreferences.length > 0 ? (
                          member.profile.dietaryPreferences.map((pref) => (
                            <span key={pref} className="sc-pref-pill">
                              {pref}
                            </span>
                          ))
                        ) : (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            None listed
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="sc-pref-group">
                      <span className="sc-pref-group__label">Favourite Cuisines</span>
                      <div className="sc-pref-pills">
                        {member.profile.favouriteCuisines.length > 0 ? (
                          member.profile.favouriteCuisines.map((cuisine) => (
                            <span key={cuisine} className="sc-pref-pill">
                              {cuisine}
                            </span>
                          ))
                        ) : (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            Open to anything
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="sc-pref-group">
                      <span className="sc-pref-group__label">Food Restrictions</span>
                      <div className="sc-pref-pills">
                        {member.profile.foodRestrictions.length > 0 ? (
                          member.profile.foodRestrictions.map((restriction) => (
                            <span
                              key={restriction}
                              className="sc-pref-pill sc-pref-pill--restriction"
                            >
                              {restriction}
                            </span>
                          ))
                        ) : (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            None reported
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {canRemove ? (
                  <div style={{ paddingBlockStart: 'var(--space-2)', borderBlockStart: '1px solid var(--border-subtle)' }}>
                    {confirmRemoveUserId === member.userId ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                          Remove {member.profile.fullName}?
                        </span>
                        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmRemoveUserId(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={busyAction === `remove-${member.userId}`}
                            onClick={() => handleRemoveMember(member.userId)}
                          >
                            Confirm
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmRemoveUserId(member.userId)}
                      >
                        <UserMinus size={14} aria-hidden="true" />
                        Remove member
                      </Button>
                    )}
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
