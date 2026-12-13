import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  GroupPreferenceSummaryDto,
  RecommendationEcosystem,
  RecommendationGenerationMode,
  RecommendationItemDto
} from '@squadchoice/shared';
import { env } from '../config/env.js';
import {
  evaluateOrderMenuRecommendations,
  evaluateRestaurantShortlist,
  generateDeterministicRecommendations,
  type ScoredRestaurantCandidate
} from '../engine/scoring.js';
import type {
  MenuCategoryDto,
  OrderAiRecommendationResultDto,
  RestaurantDto
} from '@squadchoice/shared';

const aiItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(2).max(120).optional(),
  overallCompatibilityScore: z.number().min(0).max(100),
  fairnessScore: z.number().min(0).max(100).optional(),
  reasons: z.array(z.string().min(1).max(240)).min(1).max(6),
  compromises: z.array(z.string().min(1).max(240)).max(5).default([])
});

const aiPayloadSchema = z.object({
  recommendations: z.array(aiItemSchema).min(1).max(8)
});

export interface AiProviderConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
}

export interface AiGenerationOutcome {
  mode: RecommendationGenerationMode;
  providerLabel: string;
  fallbackReason: string | null;
  results: RecommendationItemDto[];
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

export class AiProviderService {
  private readonly config: AiProviderConfig;
  private readonly fetchImpl: FetchLike;

  constructor(
    config: AiProviderConfig = {
      provider: env.AI_PROVIDER,
      apiKey: env.AI_API_KEY.trim(),
      model: env.AI_MODEL,
      baseUrl: env.AI_BASE_URL.replace(/\/$/, ''),
      timeoutMs: env.AI_TIMEOUT_MS
    },
    fetchImpl: FetchLike = fetch
  ) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  public async generateRecommendations(params: {
    summary: GroupPreferenceSummaryDto;
    ecosystem: RecommendationEcosystem;
    maxResults?: number;
  }): Promise<AiGenerationOutcome> {
    const { summary, ecosystem, maxResults = 5 } = params;

    const baseline = generateDeterministicRecommendations({
      summary,
      ecosystem,
      maxResults
    });

    if (baseline.length === 0) {
      return {
        mode: 'deterministic-fallback',
        providerLabel: 'deterministic-engine',
        fallbackReason: this.config.apiKey
          ? 'No candidates passed all hard constraints; skipped AI ranking.'
          : 'AI_API_KEY is not configured; evaluated via deterministic constraint engine.',
        results: []
      };
    }

    if (!this.config.apiKey) {
      return {
        mode: 'deterministic-fallback',
        providerLabel: 'deterministic-engine',
        fallbackReason:
          'AI_API_KEY is not configured; generated using the deterministic fairness scoring engine.',
        results: baseline
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are SquadAI, a fairness-aware group food decision engine. Only rank and explain the provided pre-verified hard-constraint-safe dining concepts. Never invent real restaurants or override allergies, dietary restrictions, or budget limits. Respond strictly with JSON: {"recommendations":[{"id":"...","overallCompatibilityScore":0-100,"fairnessScore":0-100,"reasons":["..."],"compromises":["..."]}]}.'
            },
            {
              role: 'user',
              content: JSON.stringify({
                ecosystem,
                hardConstraints: summary.hardConstraints,
                softPreferences: summary.softPreferences,
                conflicts: summary.conflicts,
                safeCandidates: baseline.map((item) => ({
                  id: item.id,
                  title: item.title,
                  cuisine: item.cuisine,
                  category: item.category,
                  estimatedBudgetPerPerson: item.estimatedBudgetPerPerson,
                  baselineCompatibilityScore: item.overallCompatibilityScore,
                  baselineFairnessScore: item.fairnessScore,
                  membersSatisfiedCount: item.membersSatisfiedCount,
                  totalMembersEvaluated: item.totalMembersEvaluated
                }))
              })
            }
          ]
        })
      });

      if (!response.ok) {
        return {
          mode: 'deterministic-fallback',
          providerLabel: 'deterministic-engine',
          fallbackReason: `AI provider returned HTTP ${response.status}; fell back to deterministic scoring engine.`,
          results: baseline
        };
      }

      const rawJson = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = rawJson?.choices?.[0]?.message?.content;
      if (!content || typeof content !== 'string') {
        return {
          mode: 'deterministic-fallback',
          providerLabel: 'deterministic-engine',
          fallbackReason:
            'AI provider returned an empty payload; fell back to deterministic scoring engine.',
          results: baseline
        };
      }

      const parsedContent = JSON.parse(content) as unknown;
      const validated = aiPayloadSchema.safeParse(parsedContent);
      if (!validated.success) {
        return {
          mode: 'deterministic-fallback',
          providerLabel: 'deterministic-engine',
          fallbackReason:
            'AI provider response failed schema validation; fell back to deterministic scoring engine.',
          results: baseline
        };
      }

      const baselineById = new Map(baseline.map((item) => [item.id, item]));
      const merged: RecommendationItemDto[] = [];
      const usedIds = new Set<string>();

      for (const aiItem of validated.data.recommendations) {
        const base = baselineById.get(aiItem.id);
        if (!base || usedIds.has(aiItem.id)) continue;
        usedIds.add(aiItem.id);

        merged.push({
          ...base,
          id: crypto.randomUUID(),
          overallCompatibilityScore: Math.round(aiItem.overallCompatibilityScore),
          fairnessScore:
            aiItem.fairnessScore !== undefined
              ? Math.round(aiItem.fairnessScore)
              : base.fairnessScore,
          reasons: aiItem.reasons,
          compromises: aiItem.compromises,
          hardConstraintsPassed: true
        });
      }

      if (merged.length === 0) {
        return {
          mode: 'deterministic-fallback',
          providerLabel: 'deterministic-engine',
          fallbackReason:
            'AI provider did not reference valid hard-constraint-safe candidates; fell back to deterministic scoring engine.',
          results: baseline
        };
      }

      // Append any remaining verified baseline items not included by AI up to maxResults
      for (const base of baseline) {
        if (merged.length >= maxResults) break;
        if (!usedIds.has(base.id)) {
          merged.push({ ...base, id: crypto.randomUUID() });
        }
      }

      const ranked = merged
        .slice(0, maxResults)
        .map((item, idx) => ({ ...item, rank: idx + 1 }));

      return {
        mode: 'ai',
        providerLabel: `${this.config.provider}:${this.config.model}`,
        fallbackReason: null,
        results: ranked
      };
    } catch (error) {
      const isAbort = error instanceof Error && error.name === 'AbortError';
      return {
        mode: 'deterministic-fallback',
        providerLabel: 'deterministic-engine',
        fallbackReason: isAbort
          ? `AI provider timed out after ${this.config.timeoutMs}ms; fell back to deterministic scoring engine.`
          : 'AI provider request failed; fell back to deterministic scoring engine.',
        results: baseline
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async generateRestaurantShortlist(params: {
    restaurants: readonly RestaurantDto[];
    summary: GroupPreferenceSummaryDto;
    planMaxBudgetPerPerson: number;
    maxDistanceKm: number;
    partySize: number;
    maxResults?: number;
  }): Promise<{
    mode: RecommendationGenerationMode;
    providerLabel: string;
    fallbackReason: string | null;
    candidates: ScoredRestaurantCandidate[];
  }> {
    const {
      restaurants,
      summary,
      planMaxBudgetPerPerson,
      maxDistanceKm,
      partySize,
      maxResults = 6
    } = params;

    const baseline = evaluateRestaurantShortlist({
      restaurants,
      summary,
      planMaxBudgetPerPerson,
      maxDistanceKm,
      partySize,
      maxResults
    });

    if (baseline.length === 0) {
      return {
        mode: 'deterministic-fallback',
        providerLabel: 'deterministic-engine',
        fallbackReason: this.config.apiKey
          ? 'No discovered restaurants passed all group hard constraints and dining plan filters.'
          : 'AI_API_KEY is not configured; evaluated restaurants via deterministic hard-constraint engine.',
        candidates: []
      };
    }

    if (!this.config.apiKey) {
      return {
        mode: 'deterministic-fallback',
        providerLabel: 'deterministic-engine',
        fallbackReason:
          'AI_API_KEY is not configured; shortlisted using the deterministic SquadAI fairness scoring engine.',
        candidates: baseline
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are SquadAI for SquadDine. Rank and explain ONLY the provided hard-constraint-verified restaurant candidates. Never invent restaurants, ratings, or override allergies, dietary restrictions, or budget limits. Respond strictly with JSON: {"recommendations":[{"id":"...","overallCompatibilityScore":0-100,"fairnessScore":0-100,"reasons":["..."],"compromises":["..."]}]}.'
            },
            {
              role: 'user',
              content: JSON.stringify({
                hardConstraints: summary.hardConstraints,
                planMaxBudgetPerPerson,
                maxDistanceKm,
                softPreferences: summary.softPreferences,
                conflicts: summary.conflicts,
                safeRestaurants: baseline.map((item) => ({
                  id: item.restaurant.id,
                  name: item.restaurant.name,
                  cuisine: item.restaurant.cuisine,
                  estimatedPricePerPerson: item.restaurant.estimatedPricePerPerson,
                  distanceKm: item.restaurant.distanceKm,
                  rating: item.restaurant.rating,
                  baselineCompatibilityScore: item.overallCompatibilityScore,
                  baselineFairnessScore: item.fairnessScore,
                  membersSatisfiedCount: item.membersSatisfiedCount,
                  totalMembersEvaluated: item.totalMembersEvaluated
                }))
              })
            }
          ]
        })
      });

      if (!response.ok) {
        return {
          mode: 'deterministic-fallback',
          providerLabel: 'deterministic-engine',
          fallbackReason: `AI provider returned HTTP ${response.status}; fell back to deterministic SquadDine shortlist engine.`,
          candidates: baseline
        };
      }

      const rawJson = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = rawJson?.choices?.[0]?.message?.content;
      if (!content || typeof content !== 'string') {
        return {
          mode: 'deterministic-fallback',
          providerLabel: 'deterministic-engine',
          fallbackReason:
            'AI provider returned an empty payload; fell back to deterministic SquadDine shortlist engine.',
          candidates: baseline
        };
      }

      const parsedContent = JSON.parse(content) as unknown;
      const validated = aiPayloadSchema.safeParse(parsedContent);
      if (!validated.success) {
        return {
          mode: 'deterministic-fallback',
          providerLabel: 'deterministic-engine',
          fallbackReason:
            'AI provider response failed schema validation; fell back to deterministic SquadDine shortlist engine.',
          candidates: baseline
        };
      }

      const byRestaurantId = new Map(baseline.map((item) => [item.restaurant.id, item]));
      const merged: ScoredRestaurantCandidate[] = [];
      const used = new Set<string>();

      for (const aiItem of validated.data.recommendations) {
        const base = byRestaurantId.get(aiItem.id);
        if (!base || used.has(aiItem.id)) continue;
        used.add(aiItem.id);
        merged.push({
          ...base,
          overallCompatibilityScore: Math.round(aiItem.overallCompatibilityScore),
          fairnessScore:
            aiItem.fairnessScore !== undefined
              ? Math.round(aiItem.fairnessScore)
              : base.fairnessScore,
          reasons: aiItem.reasons,
          compromises: aiItem.compromises
        });
      }

      if (merged.length === 0) {
        return {
          mode: 'deterministic-fallback',
          providerLabel: 'deterministic-engine',
          fallbackReason:
            'AI provider did not reference valid hard-constraint-safe restaurants; fell back to deterministic shortlist.',
          candidates: baseline
        };
      }

      for (const base of baseline) {
        if (merged.length >= maxResults) break;
        if (!used.has(base.restaurant.id)) {
          merged.push(base);
        }
      }

      return {
        mode: 'ai',
        providerLabel: `${this.config.provider}:${this.config.model}`,
        fallbackReason: null,
        candidates: merged.slice(0, maxResults).map((item, idx) => ({
          ...item,
          rank: idx + 1
        }))
      };
    } catch (error) {
      const isAbort = error instanceof Error && error.name === 'AbortError';
      return {
        mode: 'deterministic-fallback',
        providerLabel: 'deterministic-engine',
        fallbackReason: isAbort
          ? `AI provider timed out after ${this.config.timeoutMs}ms; fell back to deterministic SquadDine shortlist.`
          : 'AI provider request failed; fell back to deterministic SquadDine shortlist.',
        candidates: baseline
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async generateOrderRecommendations(params: {
    restaurants: readonly RestaurantDto[];
    menuCategories: MenuCategoryDto[];
    summary: GroupPreferenceSummaryDto;
    memberUserId: string;
    maxIndividualBudget: number | null;
  }): Promise<OrderAiRecommendationResultDto> {
    const { restaurants, menuCategories, summary, memberUserId, maxIndividualBudget } = params;

    const restaurantOutcome = await this.generateRestaurantShortlist({
      restaurants,
      summary,
      planMaxBudgetPerPerson:
        maxIndividualBudget ?? summary.hardConstraints.effectiveMaxBudgetPerPerson,
      maxDistanceKm: 25,
      partySize: Math.max(1, summary.totalMembers),
      maxResults: 4
    });

    const menuPicks = evaluateOrderMenuRecommendations({
      categories: menuCategories,
      summary,
      memberUserId,
      maxIndividualBudget
    });

    return {
      mode: restaurantOutcome.mode,
      providerLabel: restaurantOutcome.providerLabel,
      fallbackReason: restaurantOutcome.fallbackReason,
      restaurantRecommendations: restaurantOutcome.candidates.map((cand) => ({
        restaurant: cand.restaurant,
        compatibilityScore: cand.overallCompatibilityScore,
        fairnessScore: cand.fairnessScore,
        reasons: cand.reasons,
        compromises: cand.compromises
      })),
      groupSafeMenuItems: menuPicks.groupSafeMenuItems,
      personalMenuItems: menuPicks.personalMenuItems
    };
  }
}
