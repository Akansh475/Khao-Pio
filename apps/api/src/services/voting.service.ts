import type {
  CreateVotingSessionPayload,
  VotingSessionDto
} from '@squadchoice/shared';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';

export class VotingService {
  constructor(private readonly getStore: () => DataStore) {}

  private async assertMembership(groupId: string, userId: string) {
    const store = this.getStore();
    const membership = await store.getMembership(groupId, userId);
    if (!membership) {
      throw new AppError(
        'You do not have access to this group.',
        403,
        'GROUP_ACCESS_DENIED'
      );
    }
    return membership;
  }

  private async assertHost(groupId: string, userId: string) {
    const membership = await this.assertMembership(groupId, userId);
    if (membership.role !== 'HOST') {
      throw new AppError(
        'Only the group host can manage voting sessions.',
        403,
        'HOST_PERMISSION_REQUIRED'
      );
    }
    return membership;
  }

  public async createSession(
    groupId: string,
    actorUserId: string,
    input: CreateVotingSessionPayload
  ): Promise<VotingSessionDto> {
    await this.assertHost(groupId, actorUserId);

    const closesAt =
      input.durationMinutes !== undefined && input.durationMinutes !== null
        ? new Date(Date.now() + input.durationMinutes * 60 * 1000).toISOString()
        : null;

    const store = this.getStore();
    return store.createVotingSession({
      groupId,
      createdByUserId: actorUserId,
      title: input.title,
      description: input.description ?? '',
      ecosystem: input.ecosystem ?? 'shared',
      closesAt,
      options: input.options
    });
  }

  public async listSessions(
    groupId: string,
    actorUserId: string
  ): Promise<VotingSessionDto[]> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    return store.listVotingSessions(groupId, actorUserId);
  }

  public async getSession(
    groupId: string,
    votingSessionId: string,
    actorUserId: string
  ): Promise<VotingSessionDto> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    const session = await store.getVotingSession(groupId, votingSessionId, actorUserId);
    if (!session) {
      throw new AppError('Voting session not found.', 404, 'VOTING_SESSION_NOT_FOUND');
    }
    return session;
  }

  public async castVote(
    groupId: string,
    votingSessionId: string,
    actorUserId: string,
    optionId: string
  ): Promise<VotingSessionDto> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    return store.castVote(groupId, votingSessionId, actorUserId, optionId);
  }

  public async closeSession(
    groupId: string,
    votingSessionId: string,
    actorUserId: string
  ): Promise<VotingSessionDto> {
    await this.assertHost(groupId, actorUserId);
    const store = this.getStore();
    const closed = await store.closeVotingSession(groupId, votingSessionId, actorUserId);
    if (!closed) {
      throw new AppError('Voting session not found.', 404, 'VOTING_SESSION_NOT_FOUND');
    }
    return closed;
  }
}
