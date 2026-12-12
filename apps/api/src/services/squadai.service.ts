import type {
  GenerateRecommendationsPayload,
  GroupPreferenceSummaryDto,
  MemberGroupPreferenceDto,
  RecommendationSessionDto,
  UpdateMemberPreferencePayload
} from '@squadchoice/shared';
import { buildGroupPreferenceSummary } from '../engine/constraints.js';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';
import { AiProviderService } from './aiProvider.service.js';

export class SquadAiService {
  constructor(
    private readonly getStore: () => DataStore,
    private readonly aiProvider: AiProviderService = new AiProviderService()
  ) {}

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

  public async getGroupPreferencesSummary(
    groupId: string,
    actorUserId: string
  ): Promise<GroupPreferenceSummaryDto> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    const ctx = await store.getGroupPreferencesContext(groupId);
    if (!ctx) {
      throw new AppError('Group not found.', 404, 'GROUP_NOT_FOUND');
    }

    const summary = buildGroupPreferenceSummary({
      groupId: ctx.groupId,
      groupName: ctx.groupName,
      groupMaxBudgetPerPerson: ctx.maxBudgetPerPerson,
      members: ctx.members
    });

    await store.saveGroupPreferenceSummary(summary);
    return summary;
  }

  public async updateMemberPreference(
    groupId: string,
    actorUserId: string,
    targetUserId: string,
    input: UpdateMemberPreferencePayload
  ): Promise<{ preference: MemberGroupPreferenceDto; summary: GroupPreferenceSummaryDto }> {
    await this.assertMembership(groupId, actorUserId);

    if (actorUserId !== targetUserId) {
      throw new AppError(
        'You can only update your own group preferences.',
        403,
        'PREFERENCE_MODIFICATION_FORBIDDEN'
      );
    }

    const store = this.getStore();
    const updated = await store.upsertMemberGroupPreference(groupId, targetUserId, input);
    if (!updated) {
      throw new AppError('Member preference record not found.', 404, 'MEMBER_NOT_FOUND');
    }

    const summary = await this.getGroupPreferencesSummary(groupId, actorUserId);
    return { preference: updated, summary };
  }

  public async generateRecommendations(
    groupId: string,
    actorUserId: string,
    input: GenerateRecommendationsPayload
  ): Promise<RecommendationSessionDto> {
    const summary = await this.getGroupPreferencesSummary(groupId, actorUserId);
    const ecosystem = input.ecosystem ?? 'shared';
    const maxResults = input.maxResults ?? 5;

    const outcome = await this.aiProvider.generateRecommendations({
      summary,
      ecosystem,
      maxResults
    });

    const store = this.getStore();
    return store.createRecommendationSession({
      groupId,
      createdByUserId: actorUserId,
      ecosystem,
      mode: outcome.mode,
      providerLabel: outcome.providerLabel,
      fallbackReason: outcome.fallbackReason,
      summarySnapshot: summary,
      results: outcome.results
    });
  }

  public async listRecommendationSessions(
    groupId: string,
    actorUserId: string
  ): Promise<RecommendationSessionDto[]> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    return store.listRecommendationSessions(groupId);
  }

  public async getRecommendationSession(
    groupId: string,
    sessionId: string,
    actorUserId: string
  ): Promise<RecommendationSessionDto> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    const session = await store.getRecommendationSession(groupId, sessionId);
    if (!session) {
      throw new AppError(
        'Recommendation session not found.',
        404,
        'RECOMMENDATION_SESSION_NOT_FOUND'
      );
    }
    return session;
  }
}
