import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Trophy,
  Vote
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { GroupDetailDto, VotingSessionDto } from '@squadchoice/shared';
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
import './GroupVotingPage.css';

export function GroupVotingPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const { setActiveGroupId } = useActiveGroup();
  const { notify } = useToast();

  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [sessions, setSessions] = useState<VotingSessionDto[]>([]);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Host create voting session state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [optionInputs, setOptionInputs] = useState<string[]>(['', '']);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  const loadVoting = useCallback(
    async (signal?: AbortSignal) => {
      if (!groupId) return;
      setLoading(true);
      setError(null);
      setActiveGroupId(groupId);
      try {
        const [groupRes, voteRes] = await Promise.all([
          apiClient.groups.getDetail(groupId, signal),
          apiClient.voting.list(groupId, signal)
        ]);
        setGroup(groupRes.group);
        setSessions(voteRes.sessions);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to load voting sessions.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [groupId, setActiveGroupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadVoting(controller.signal);
    return () => controller.abort();
  }, [loadVoting]);

  const isHost = group?.currentUserRole === 'HOST';

  const handleCreateSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!groupId) return;
    setCreateError(null);

    if (title.trim().length < 3) {
      setCreateError('Voting title must be at least 3 characters.');
      return;
    }

    const cleanedOptions = optionInputs
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    if (cleanedOptions.length < 2) {
      setCreateError('Please enter at least 2 non-empty voting options.');
      return;
    }

    let parsedDuration: number | null = null;
    if (durationMinutes.trim() !== '') {
      const num = Number(durationMinutes);
      if (!Number.isInteger(num) || num < 1 || num > 10080) {
        setCreateError('Duration must be a whole number between 1 and 10080 minutes.');
        return;
      }
      parsedDuration = num;
    }

    setCreating(true);
    try {
      const res = await apiClient.voting.create(groupId, {
        title: title.trim(),
        description: description.trim(),
        ecosystem: 'shared',
        durationMinutes: parsedDuration,
        options: cleanedOptions.map((optTitle) => ({ title: optTitle }))
      });
      setSessions((prev) => [res.session, ...prev]);
      setTitle('');
      setDescription('');
      setDurationMinutes('');
      setOptionInputs(['', '']);
      notify('Voting session created!', 'success');
    } catch (err) {
      setCreateError(
        err instanceof ApiClientError ? err.message : 'Could not create voting session.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleCastVote = async (votingSessionId: string) => {
    if (!groupId) return;
    const optionId = selectedOptions[votingSessionId];
    if (!optionId) {
      notify('Select an option before submitting your vote.', 'error');
      return;
    }

    setBusySessionId(votingSessionId);
    try {
      const res = await apiClient.voting.castVote(groupId, votingSessionId, { optionId });
      setSessions((prev) =>
        prev.map((s) => (s.id === votingSessionId ? res.session : s))
      );
      notify('Your vote has been recorded.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to cast vote.',
        'error'
      );
    } finally {
      setBusySessionId(null);
    }
  };

  const handleCloseSession = async (votingSessionId: string) => {
    if (!groupId) return;
    setBusySessionId(votingSessionId);
    try {
      const res = await apiClient.voting.close(groupId, votingSessionId);
      setSessions((prev) =>
        prev.map((s) => (s.id === votingSessionId ? res.session : s))
      );
      notify('Voting session closed.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to close voting session.',
        'error'
      );
    } finally {
      setBusySessionId(null);
    }
  };

  if (loading) {
    return (
      <section className="sc-voting-page">
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading group voting sessions…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !group || !groupId) {
    return (
      <section className="sc-voting-page">
        <Container narrow>
          <Button to={groupId ? `/groups/${groupId}` : '/groups'} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load voting sessions">
              <p style={{ margin: '0 0 var(--space-3)' }}>
                {error ?? 'Voting workspace unavailable.'}
              </p>
              {groupId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadVoting()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </Button>
              ) : null}
            </AlertBanner>
          </div>
        </Container>
      </section>
    );
  }

  return (
    <section className="sc-voting-page" aria-labelledby="voting-title">
      <Container narrow>
        <div className="sc-voting-top">
          <Button to={`/groups/${groupId}`} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to {group.name}
          </Button>

          <Button to={`/groups/${groupId}/ai`} variant="secondary" size="sm">
            <Sparkles size={15} aria-hidden="true" />
            SquadAI Recommendations
          </Button>
        </div>

        <div className="sc-voting-header">
          <Badge tone="cobalt">Group Voting Infrastructure</Badge>
          <h1 id="voting-title" style={{ fontSize: 'var(--text-h2)' }}>
            {group.name} Voting Sessions
          </h1>
          <p style={{ color: 'var(--text-secondary)', maxInlineSize: '58ch' }}>
            Single-choice squad polls with duplicate-vote protection, live vote counts, and
            host-controlled closing.
          </p>
        </div>

        <div className="sc-voting-layout">
          {isHost ? (
            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <div>
                <Badge tone="coral">Host Controls</Badge>
                <h2 style={{ marginBlockStart: 'var(--space-2)' }}>Create Voting Session</h2>
              </div>

              {createError ? <AlertBanner tone="error">{createError}</AlertBanner> : null}

              <form className="sc-voting-create-form" onSubmit={handleCreateSession} noValidate>
                <FormField
                  label="Poll title"
                  name="votingTitle"
                  placeholder="Where should we lean for Friday dinner?"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />

                <FormField
                  label="Description"
                  name="votingDescription"
                  optionalText="Optional"
                  placeholder="Vote on your preferred dining concept before 6 PM."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />

                <FormField
                  label="Deadline duration (minutes)"
                  name="durationMinutes"
                  type="number"
                  min="1"
                  max="10080"
                  optionalText="Optional"
                  placeholder="Leave blank until closed manually"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />

                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                    Voting Options (min 2)
                  </span>
                  {optionInputs.map((optVal, idx) => (
                    <div key={idx} className="sc-voting-option-input-row">
                      <div style={{ flex: 1 }}>
                        <FormField
                          label={`Option ${idx + 1}`}
                          value={optVal}
                          placeholder={`Option ${idx + 1}`}
                          onChange={(e) => {
                            const copy = [...optionInputs];
                            copy[idx] = e.target.value;
                            setOptionInputs(copy);
                          }}
                        />
                      </div>
                      {optionInputs.length > 2 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove option ${idx + 1}`}
                          style={{ marginBlockStart: '1.75rem' }}
                          onClick={() =>
                            setOptionInputs((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  ))}

                  {optionInputs.length < 10 ? (
                    <div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setOptionInputs((prev) => [...prev, ''])}
                      >
                        <Plus size={14} aria-hidden="true" />
                        Add Option
                      </Button>
                    </div>
                  ) : null}
                </div>

                <div>
                  <Button type="submit" variant="primary" disabled={creating}>
                    <Vote size={16} aria-hidden="true" />
                    {creating ? 'Creating session…' : 'Launch Voting Session'}
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}

          <div className="sc-voting-sessions">
            <h2>Active &amp; Past Polls ({sessions.length})</h2>

            {sessions.length === 0 ? (
              <Card style={{ gap: 'var(--space-2)' }}>
                <h3>No voting sessions yet</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                  {isHost
                    ? 'Create a voting session above or send top SquadAI recommendations directly to a vote.'
                    : 'Waiting for the group host to open a voting session.'}
                </p>
              </Card>
            ) : (
              sessions.map((session) => {
                const canVote = session.status === 'OPEN' && !session.userVotedOptionId;
                const chosenId =
                  session.userVotedOptionId ?? selectedOptions[session.id] ?? '';
                const winners = session.options.filter((o) =>
                  session.winningOptionIds.includes(o.id)
                );

                return (
                  <Card key={session.id} elevated className="sc-voting-session-card">
                    <div className="sc-voting-session-card__head">
                      <div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                          <Badge tone={session.status === 'OPEN' ? 'sage' : 'neutral'}>
                            {session.status}
                          </Badge>
                          <Badge tone="neutral">
                            {session.totalVotes} / {session.eligibleVotersCount} voted
                          </Badge>
                          {session.closesAt ? (
                            <Badge tone="amber">
                              {session.isExpired
                                ? 'Deadline passed'
                                : `Closes ${new Date(session.closesAt).toLocaleString()}`}
                            </Badge>
                          ) : null}
                        </div>
                        <h3 style={{ marginBlockStart: 'var(--space-2)' }}>{session.title}</h3>
                        {session.description ? (
                          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                            {session.description}
                          </p>
                        ) : null}
                      </div>

                      {isHost && session.status === 'OPEN' ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busySessionId === session.id}
                          onClick={() => handleCloseSession(session.id)}
                        >
                          <Lock size={14} aria-hidden="true" />
                          Close Voting
                        </Button>
                      ) : null}
                    </div>

                    {session.status === 'CLOSED' && winners.length > 0 ? (
                      <AlertBanner tone="success" title={winners.length > 1 ? 'Tied Winners' : 'Winning Option'}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Trophy size={15} aria-hidden="true" />
                          {winners.map((w) => w.title).join(' & ')} ({winners[0].voteCount}{' '}
                          {winners[0].voteCount === 1 ? 'vote' : 'votes'})
                        </span>
                      </AlertBanner>
                    ) : null}

                    <div className="sc-voting-options-list" role={canVote ? 'radiogroup' : undefined} aria-label={session.title}>
                      {session.options.map((opt) => {
                        const isWinner = session.winningOptionIds.includes(opt.id);
                        const isChosen = chosenId === opt.id;
                        const isMyVote = session.userVotedOptionId === opt.id;

                        return (
                          <label
                            key={opt.id}
                            className={[
                              'sc-vote-option',
                              canVote ? 'sc-vote-option--selectable' : '',
                              isChosen && !isWinner ? 'sc-vote-option--selected' : '',
                              isWinner ? 'sc-vote-option--winner' : ''
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          >
                            <div className="sc-vote-option__row">
                              <span className="sc-vote-option__label">
                                {canVote ? (
                                  <input
                                    type="radio"
                                    name={`vote-${session.id}`}
                                    value={opt.id}
                                    checked={isChosen}
                                    onChange={() =>
                                      setSelectedOptions((prev) => ({
                                        ...prev,
                                        [session.id]: opt.id
                                      }))
                                    }
                                  />
                                ) : isMyVote ? (
                                  <CheckCircle2
                                    size={16}
                                    aria-hidden="true"
                                    style={{ color: 'var(--accent-primary)', marginBlockStart: '0.15rem' }}
                                  />
                                ) : null}
                                <span>
                                  {opt.title}
                                  {isMyVote ? ' (Your vote)' : ''}
                                </span>
                              </span>

                              <span className="sc-vote-option__stats">
                                {opt.voteCount} {opt.voteCount === 1 ? 'vote' : 'votes'} ({opt.voteShare}%)
                              </span>
                            </div>

                            {opt.description ? (
                              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                                {opt.description}
                              </span>
                            ) : null}

                            <div className="sc-meter-track">
                              <div
                                className={`sc-meter-fill ${isWinner ? 'sc-meter-fill--sage' : ''}`.trim()}
                                style={{ inlineSize: `${opt.voteShare}%` }}
                              />
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    <div className="sc-voting-footer">
                      <span>Single-choice vote • Duplicate votes blocked</span>
                      {canVote ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={busySessionId === session.id || !selectedOptions[session.id]}
                          onClick={() => handleCastVote(session.id)}
                        >
                          <Vote size={14} aria-hidden="true" />
                          {busySessionId === session.id ? 'Submitting…' : 'Submit Vote'}
                        </Button>
                      ) : session.userVotedOptionId ? (
                        <Badge tone="sage">Vote recorded</Badge>
                      ) : (
                        <Badge tone="neutral">Closed</Badge>
                      )}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
