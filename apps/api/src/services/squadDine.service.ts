import crypto from 'node:crypto';
import type {
  CreateDiningPlanPayload,
  CreateGroupOrderPayload,
  CreateOrderFromDiningPlanPayload,
  DiningPlanDto,
  GenerateDiningShortlistPayload,
  GroupOrderDto,
  RecordDiningHandoffPayload,
  SelectDiningWinnerPayload,
  StartDiningVotePayload,
  UpdateDiningPlanPayload
} from '@squadchoice/shared';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';
import { AiProviderService } from './aiProvider.service.js';
import { RestaurantDiscoveryService } from './restaurantDiscovery.service.js';
import { SquadAiService } from './squadai.service.js';
import { VotingService } from './voting.service.js';

export class SquadDineService {
  constructor(
    private readonly getStore: () => DataStore,
    private readonly squadAiService: SquadAiService,
    private readonly votingService: VotingService,
    private readonly discoveryService: RestaurantDiscoveryService,
    private readonly aiProvider: AiProviderService = new AiProviderService(),
    private readonly createGroupOrder?: (
      actorUserId: string,
      payload: CreateGroupOrderPayload
    ) => Promise<GroupOrderDto>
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

  private async assertHost(groupId: string, userId: string) {
    const membership = await this.assertMembership(groupId, userId);
    if (membership.role !== 'HOST') {
      throw new AppError(
        'Only the group host can perform this dining plan action.',
        403,
        'HOST_PERMISSION_REQUIRED'
      );
    }
    return membership;
  }

  public async listPlansForUser(userId: string): Promise<DiningPlanDto[]> {
    const store = this.getStore();
    return store.listDiningPlansForUser(userId);
  }

  public async listPlansForGroup(
    groupId: string,
    actorUserId: string
  ): Promise<DiningPlanDto[]> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    return store.listDiningPlansForGroup(groupId, actorUserId);
  }

  public async getPlan(
    groupId: string,
    planId: string,
    actorUserId: string
  ): Promise<DiningPlanDto> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    const plan = await store.getDiningPlan(groupId, planId, actorUserId);
    if (!plan) {
      throw new AppError('Dining plan not found.', 404, 'DINING_PLAN_NOT_FOUND');
    }
    return plan;
  }

  public async createPlan(
    groupId: string,
    actorUserId: string,
    input: CreateDiningPlanPayload
  ): Promise<DiningPlanDto> {
    await this.assertHost(groupId, actorUserId);
    const summary = await this.squadAiService.getGroupPreferencesSummary(groupId, actorUserId);
    const effectiveBudgetCapPerPerson = Math.min(
      input.maxBudgetPerPerson,
      summary.hardConstraints.effectiveMaxBudgetPerPerson
    );

    const store = this.getStore();
    return store.createDiningPlan({
      groupId,
      createdByUserId: actorUserId,
      title: input.title,
      diningDate: input.diningDate,
      preferredTime: input.preferredTime,
      locationArea: input.locationArea,
      partySize: input.partySize,
      maxBudgetPerPerson: input.maxBudgetPerPerson,
      effectiveBudgetCapPerPerson,
      maxDistanceKm: input.maxDistanceKm,
      occasion: input.occasion ?? '',
      additionalRequirements: input.additionalRequirements ?? ''
    });
  }

  public async updatePlan(
    groupId: string,
    planId: string,
    actorUserId: string,
    input: UpdateDiningPlanPayload
  ): Promise<DiningPlanDto> {
    await this.assertHost(groupId, actorUserId);
    const store = this.getStore();
    const updated = await store.updateDiningPlan(groupId, planId, input, actorUserId);
    if (!updated) {
      throw new AppError('Dining plan not found.', 404, 'DINING_PLAN_NOT_FOUND');
    }
    return updated;
  }

  public async generateShortlist(
    groupId: string,
    planId: string,
    actorUserId: string,
    input: GenerateDiningShortlistPayload = {}
  ): Promise<DiningPlanDto> {
    await this.assertHost(groupId, actorUserId);
    const plan = await this.getPlan(groupId, planId, actorUserId);
    const summary = await this.squadAiService.getGroupPreferencesSummary(groupId, actorUserId);

    const discovery = await this.discoveryService.search({
      cuisine: input.cuisineFilter
    });

    if (discovery.provider.mode === 'unavailable') {
      throw new AppError(
        discovery.provider.message ?? 'Restaurant provider is currently unavailable.',
        503,
        'RESTAURANT_PROVIDER_UNAVAILABLE'
      );
    }

    const aiOutcome = await this.aiProvider.generateRestaurantShortlist({
      restaurants: discovery.restaurants,
      summary,
      planMaxBudgetPerPerson: plan.maxBudgetPerPerson,
      maxDistanceKm: plan.maxDistanceKm,
      partySize: plan.partySize,
      maxResults: input.maxResults ?? 5
    });

    const store = this.getStore();
    const recResults = aiOutcome.candidates.map((cand) => ({
      id: crypto.randomUUID(),
      rank: cand.rank,
      title: cand.restaurant.name,
      cuisine: cand.restaurant.cuisine,
      category: cand.restaurant.category,
      dietaryTags: cand.restaurant.dietaryCompatibility.vegetarianFriendlyVerified
        ? ['Vegetarian-Friendly', ...cand.restaurant.dietaryCompatibility.supportedRestrictions.slice(0, 3)]
        : cand.restaurant.dietaryCompatibility.supportedRestrictions.slice(0, 4),
      estimatedBudgetPerPerson: cand.costEstimate.totalEstimatedPerPerson,
      overallCompatibilityScore: cand.overallCompatibilityScore,
      membersSatisfiedCount: cand.membersSatisfiedCount,
      totalMembersEvaluated: cand.totalMembersEvaluated,
      budgetCompatibilityScore: cand.budgetCompatibilityScore,
      dietaryCompatibilityScore: cand.dietaryCompatibilityScore,
      preferenceCompatibilityScore: cand.preferenceCompatibilityScore,
      fairnessScore: cand.fairnessScore,
      reasons: cand.reasons,
      compromises: cand.compromises,
      excludedAllergens: cand.excludedAllergens,
      hardConstraintsPassed: true
    }));

    const recSession = await store.createRecommendationSession({
      groupId,
      createdByUserId: actorUserId,
      ecosystem: 'squad-dine',
      mode: aiOutcome.mode,
      providerLabel: aiOutcome.providerLabel,
      fallbackReason: aiOutcome.fallbackReason,
      summarySnapshot: summary,
      results: recResults
    });

    const effectiveBudgetCapPerPerson = Math.min(
      plan.maxBudgetPerPerson,
      summary.hardConstraints.effectiveMaxBudgetPerPerson
    );

    const saved = await store.saveDiningShortlist({
      groupId,
      planId,
      recommendationSessionId: recSession.id,
      effectiveBudgetCapPerPerson,
      aiMode: aiOutcome.mode,
      aiProviderLabel: aiOutcome.providerLabel,
      aiFallbackReason: aiOutcome.fallbackReason,
      providerMeta: discovery.provider,
      items: aiOutcome.candidates.map((cand) => ({
        restaurantId: cand.restaurant.id,
        rank: cand.rank,
        restaurant: cand.restaurant,
        costEstimate: cand.costEstimate,
        overallCompatibilityScore: cand.overallCompatibilityScore,
        fairnessScore: cand.fairnessScore,
        budgetCompatibilityScore: cand.budgetCompatibilityScore,
        dietaryCompatibilityScore: cand.dietaryCompatibilityScore,
        preferenceCompatibilityScore: cand.preferenceCompatibilityScore,
        membersSatisfiedCount: cand.membersSatisfiedCount,
        totalMembersEvaluated: cand.totalMembersEvaluated,
        reasons: cand.reasons,
        compromises: cand.compromises,
        excludedAllergens: cand.excludedAllergens,
        hardConstraintsPassed: true
      })),
      viewerUserId: actorUserId
    });

    if (!saved) {
      throw new AppError('Dining plan not found.', 404, 'DINING_PLAN_NOT_FOUND');
    }

    return saved;
  }

  public async startVoting(
    groupId: string,
    planId: string,
    actorUserId: string,
    input: StartDiningVotePayload = {}
  ): Promise<DiningPlanDto> {
    await this.assertHost(groupId, actorUserId);
    const plan = await this.getPlan(groupId, planId, actorUserId);

    if (plan.shortlist.length < 2) {
      throw new AppError(
        'Generate a shortlist with at least 2 restaurants before starting a group vote.',
        400,
        'SHORTLIST_TOO_SMALL'
      );
    }

    const chosenItems =
      input.shortlistItemIds && input.shortlistItemIds.length >= 2
        ? plan.shortlist.filter((item) => input.shortlistItemIds!.includes(item.id))
        : plan.shortlist.slice(0, 5);

    if (chosenItems.length < 2) {
      throw new AppError(
        'Select at least 2 shortlisted restaurants for voting.',
        400,
        'INVALID_SHORTLIST_SELECTION'
      );
    }

    const votingSession = await this.votingService.createSession(groupId, actorUserId, {
      title: input.title ?? `${plan.title} — Restaurant Vote`,
      description:
        input.description ??
        `Vote for ${plan.diningDate} at ${plan.preferredTime} (${plan.locationArea}, est. cap $${plan.effectiveBudgetCapPerPerson}/person).`,
      ecosystem: 'squad-dine',
      durationMinutes: input.durationMinutes ?? null,
      options: chosenItems.map((item) => ({
        title: item.restaurant.name,
        description: `${item.restaurant.cuisine} • Est. $${item.costEstimate.totalEstimatedPerPerson}/person • ${item.overallCompatibilityScore}% SquadAI match`
      }))
    });

    const optionLinks = chosenItems.map((item, idx) => ({
      shortlistItemId: item.id,
      votingOptionId: votingSession.options[idx].id
    }));

    const store = this.getStore();
    const updated = await store.linkDiningVotingSession({
      groupId,
      planId,
      votingSessionId: votingSession.id,
      optionLinks,
      viewerUserId: actorUserId
    });

    if (!updated) {
      throw new AppError('Dining plan not found.', 404, 'DINING_PLAN_NOT_FOUND');
    }

    return updated;
  }

  public async castVote(
    groupId: string,
    planId: string,
    actorUserId: string,
    optionId: string
  ): Promise<DiningPlanDto> {
    await this.assertMembership(groupId, actorUserId);
    const plan = await this.getPlan(groupId, planId, actorUserId);
    if (!plan.votingSessionId) {
      throw new AppError(
        'No active restaurant voting session exists for this dining plan.',
        400,
        'VOTING_NOT_STARTED'
      );
    }

    await this.votingService.castVote(groupId, plan.votingSessionId, actorUserId, optionId);
    return this.getPlan(groupId, planId, actorUserId);
  }

  public async closeVoting(
    groupId: string,
    planId: string,
    actorUserId: string
  ): Promise<DiningPlanDto> {
    await this.assertHost(groupId, actorUserId);
    const plan = await this.getPlan(groupId, planId, actorUserId);
    if (!plan.votingSessionId) {
      throw new AppError(
        'No restaurant voting session exists for this dining plan.',
        400,
        'VOTING_NOT_STARTED'
      );
    }

    await this.votingService.closeSession(groupId, plan.votingSessionId, actorUserId);
    return this.getPlan(groupId, planId, actorUserId);
  }

  public async selectWinner(
    groupId: string,
    planId: string,
    actorUserId: string,
    input: SelectDiningWinnerPayload
  ): Promise<DiningPlanDto> {
    await this.assertHost(groupId, actorUserId);
    const plan = await this.getPlan(groupId, planId, actorUserId);

    if (plan.votingSession && plan.votingSession.status === 'OPEN') {
      throw new AppError(
        'Close the active voting session before manually selecting a winner.',
        400,
        'VOTING_STILL_OPEN'
      );
    }

    const store = this.getStore();
    await store.materializeExpiredSessions();

    if (
      plan.votingOutcome === 'TIE' &&
      plan.tiedShortlistItemIds.length > 0 &&
      !plan.tiedShortlistItemIds.includes(input.shortlistItemId)
    ) {
      throw new AppError(
        'When breaking a voting tie, choose one of the tied restaurants.',
        400,
        'INVALID_TIE_BREAKER_SELECTION'
      );
    }

    const updated = await store.selectDiningPlanWinner(
      groupId,
      planId,
      input.shortlistItemId,
      actorUserId
    );
    if (!updated) {
      throw new AppError('Dining plan not found.', 404, 'DINING_PLAN_NOT_FOUND');
    }
    return updated;
  }

  public async recordHandoff(
    groupId: string,
    planId: string,
    actorUserId: string,
    input: RecordDiningHandoffPayload
  ): Promise<DiningPlanDto> {
    await this.assertMembership(groupId, actorUserId);
    const plan = await this.getPlan(groupId, planId, actorUserId);
    if (!plan.selectedItem) {
      throw new AppError(
        'Select or vote on a winning restaurant before initiating reservation handoff.',
        400,
        'NO_SELECTED_RESTAURANT'
      );
    }

    const handoff = plan.selectedItem.restaurant.reservationHandoff;
    const externalUrl =
      input.action === 'external_link_opened'
        ? handoff.bookingUrl ?? handoff.websiteUrl
        : handoff.websiteUrl ?? handoff.bookingUrl;

    const store = this.getStore();
    const updated = await store.recordDiningPlanHandoff({
      groupId,
      planId,
      handoffStatus:
        input.action === 'external_link_opened' ? 'EXTERNAL_LINK_OPENED' : 'CONTACT_COPIED',
      externalUrl,
      notes: input.notes ?? '',
      viewerUserId: actorUserId
    });
    if (!updated) {
      throw new AppError('Dining plan not found.', 404, 'DINING_PLAN_NOT_FOUND');
    }
    return updated;
  }

  public async createOrderFromPlan(
    groupId: string,
    planId: string,
    actorUserId: string,
    input: CreateOrderFromDiningPlanPayload = {}
  ): Promise<{ order: GroupOrderDto; created: boolean }> {
    await this.assertHost(groupId, actorUserId);
    const plan = await this.getPlan(groupId, planId, actorUserId);
    const store = this.getStore();

    if (plan.linkedOrderId) {
      const existingOrder = await store.getGroupOrder(plan.linkedOrderId);
      if (existingOrder && existingOrder.status !== 'CANCELLED') {
        return { order: existingOrder, created: false };
      }
    }

    if (!plan.selectedItem) {
      throw new AppError(
        'Select or vote on a winning restaurant before creating a SquadOrder from this dining plan.',
        400,
        'NO_SELECTED_RESTAURANT'
      );
    }

    if (!this.createGroupOrder) {
      throw new AppError(
        'SquadOrder creation bridge is unavailable.',
        500,
        'ORDER_BRIDGE_UNAVAILABLE'
      );
    }

    const parsedPlanDate = Date.parse(`${plan.diningDate}T${plan.preferredTime}:00`);
    const fallbackDeadline = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
    const derivedDeadline =
      !Number.isNaN(parsedPlanDate) && parsedPlanDate > Date.now() + 15 * 60_000
        ? new Date(parsedPlanDate).toISOString()
        : fallbackDeadline;

    const contextNotes = [
      plan.occasion ? `Occasion: ${plan.occasion}` : '',
      plan.additionalRequirements
    ]
      .filter(Boolean)
      .join(' | ');

    const fulfillmentType = input.fulfillmentType ?? 'PICKUP';
    try {
      const order = await this.createGroupOrder(actorUserId, {
        groupId: plan.groupId,
        restaurantId: plan.selectedItem.restaurant.id,
        diningPlanId: plan.id,
        title: input.title?.trim() || `${plan.title} — Group Order`,
        orderDeadline: input.orderDeadline ?? derivedDeadline,
        fulfillmentType,
        deliveryAddress:
          input.deliveryAddress?.trim() ??
          (fulfillmentType === 'PICKUP' ? plan.locationArea : ''),
        maxIndividualBudget:
          input.maxIndividualBudget !== undefined
            ? input.maxIndividualBudget
            : plan.maxBudgetPerPerson,
        instructions: input.instructions?.trim() ?? contextNotes,
        openImmediately: true
      });

      return { order, created: true };
    } catch (error) {
      if (error instanceof AppError && error.code === 'DINING_PLAN_ORDER_ALREADY_EXISTS') {
        const refreshedPlan = await this.getPlan(groupId, planId, actorUserId);
        if (refreshedPlan.linkedOrderId) {
          const existingOrder = await store.getGroupOrder(refreshedPlan.linkedOrderId);
          if (existingOrder && existingOrder.status !== 'CANCELLED') {
            return { order: existingOrder, created: false };
          }
        }
      }
      throw error;
    }
  }
}
