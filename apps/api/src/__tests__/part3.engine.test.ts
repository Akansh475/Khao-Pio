import { describe, expect, it, vi } from 'vitest';
import type { MemberGroupPreferenceDto } from '@squadchoice/shared';
import { CULINARY_CONCEPT_CATALOG, type CulinaryConcept } from '../engine/catalog.js';
import { buildGroupPreferenceSummary } from '../engine/constraints.js';
import { generateDeterministicRecommendations } from '../engine/scoring.js';
import { AiProviderService } from '../services/aiProvider.service.js';

function makeMember(
  overrides: Partial<MemberGroupPreferenceDto> & { userId: string; fullName: string }
): MemberGroupPreferenceDto {
  return {
    groupId: '00000000-0000-4000-8000-000000000001',
    avatarUrl: null,
    role: 'MEMBER',
    preferredCuisines: [],
    dietaryStyle: 'omnivore',
    dietaryRestrictions: [],
    foodAllergies: [],
    maxIndividualBudget: null,
    preferredFoodCategories: [],
    dislikedIngredients: [],
    ambiencePreferences: [],
    additionalNotes: '',
    hasCustomGroupPreferences: true,
    updatedAt: '2026-12-12T10:00:00.000Z',
    ...overrides
  };
}

describe('SquadAI Constraint Engine, Scoring & AI Fallback', () => {
  it('aggregates hard constraints, tightens effective budget, and detects conflicts', () => {
    const summary = buildGroupPreferenceSummary({
      groupId: '00000000-0000-4000-8000-000000000001',
      groupName: 'Design Lunch',
      groupMaxBudgetPerPerson: 40,
      members: [
        makeMember({
          userId: 'u1',
          fullName: 'Maya Host',
          role: 'HOST',
          dietaryStyle: 'omnivore',
          preferredCuisines: ['Japanese'],
          preferredFoodCategories: ['Sushi & Poke'],
          maxIndividualBudget: 35
        }),
        makeMember({
          userId: 'u2',
          fullName: 'Sam Vegan',
          dietaryStyle: 'vegan',
          foodAllergies: ['Shellfish Allergy'],
          dietaryRestrictions: ['Dairy-Free'],
          preferredCuisines: ['Mediterranean'],
          maxIndividualBudget: 18
        })
      ]
    });

    expect(summary.hardConstraints.dietaryFloor).toBe('vegan');
    expect(summary.hardConstraints.allergies).toEqual(['Shellfish Allergy']);
    expect(summary.hardConstraints.strictDietaryRestrictions).toEqual(['Dairy-Free']);
    expect(summary.hardConstraints.effectiveMaxBudgetPerPerson).toBe(18);
    expect(summary.conflicts.map((c) => c.id)).toEqual(
      expect.arrayContaining(['dietary-style-mix', 'budget-ceiling-tight', 'allergy-seafood-tension'])
    );
  });

  it('strictly filters out recommendations violating allergies, restrictions, or budget', () => {
    const summary = buildGroupPreferenceSummary({
      groupId: 'g1',
      groupName: 'Allergy Safe Squad',
      groupMaxBudgetPerPerson: 30,
      members: [
        makeMember({
          userId: 'u1',
          fullName: 'Alice',
          dietaryStyle: 'vegan',
          foodAllergies: ['Peanut Allergy', 'Shellfish Allergy'],
          dietaryRestrictions: ['Gluten-Free', 'Dairy-Free'],
          maxIndividualBudget: 19,
          preferredCuisines: ['Thai', 'Japanese', 'Italian']
        })
      ]
    });

    const results = generateDeterministicRecommendations({
      summary,
      ecosystem: 'shared',
      maxResults: 10
    });

    expect(results.length).toBeGreaterThan(0);
    for (const item of results) {
      expect(item.hardConstraintsPassed).toBe(true);
      expect(item.estimatedBudgetPerPerson).toBeLessThanOrEqual(19);
      // Thai (Peanuts), Japanese (Shellfish), Italian (Gluten/Dairy) must all be excluded
      expect(item.cuisine).not.toBe('Thai');
      expect(item.cuisine).not.toBe('Japanese');
      expect(item.cuisine).not.toBe('Italian');
    }
  });

  it('prevents single-member preference dominance via fairness scoring', () => {
    const summary = buildGroupPreferenceSummary({
      groupId: 'g-fair',
      groupName: 'Balanced Trio',
      groupMaxBudgetPerPerson: 30,
      members: [
        makeMember({
          userId: 'u1',
          fullName: 'Member A',
          preferredCuisines: ['Italian'],
          preferredFoodCategories: ['Pizza & Flatbreads'],
          dislikedIngredients: ['Cilantro']
        }),
        makeMember({
          userId: 'u2',
          fullName: 'Member B',
          preferredCuisines: ['Mediterranean'],
          preferredFoodCategories: ['Small Plates & Mezze']
        }),
        makeMember({
          userId: 'u3',
          fullName: 'Member C',
          preferredCuisines: ['Mediterranean'],
          preferredFoodCategories: ['Small Plates & Mezze']
        })
      ]
    });

    const customCatalog: CulinaryConcept[] = [
      {
        ...CULINARY_CONCEPT_CATALOG[5], // Italian pizza: great for A, zero cuisine/category for B & C
        id: 'polarizing',
        title: 'Italian Pizza Only',
        cuisine: 'Italian',
        category: 'Pizza & Flatbreads',
        coreAllergens: []
      },
      {
        ...CULINARY_CONCEPT_CATALOG[0], // Mediterranean mezze: great for B & C, good neutral base for A
        id: 'balanced',
        title: 'Mediterranean Mezze & Flatbreads',
        cuisine: 'Mediterranean',
        category: 'Small Plates & Mezze',
        keyIngredients: []
      }
    ];

    const results = generateDeterministicRecommendations({
      summary,
      ecosystem: 'shared',
      catalog: customCatalog
    });

    expect(results[0].title).toBe('Mediterranean Mezze & Flatbreads');
    expect(results[0].fairnessScore).toBeGreaterThanOrEqual(results[1].fairnessScore);
    expect(results[0].membersSatisfiedCount).toBeGreaterThanOrEqual(2);
  });

  it('falls back honestly when AI_API_KEY is missing, provider fails, or response is invalid', async () => {
    const summary = buildGroupPreferenceSummary({
      groupId: 'g-ai',
      groupName: 'AI Test Group',
      groupMaxBudgetPerPerson: 25,
      members: [
        makeMember({
          userId: 'u1',
          fullName: 'Alex',
          preferredCuisines: ['Mexican']
        })
      ]
    });

    // 1. Missing API key
    const noKeyProvider = new AiProviderService({
      provider: 'openai-compatible',
      apiKey: '',
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com/v1',
      timeoutMs: 3000
    });
    const noKeyOutcome = await noKeyProvider.generateRecommendations({
      summary,
      ecosystem: 'shared'
    });
    expect(noKeyOutcome.mode).toBe('deterministic-fallback');
    expect(noKeyOutcome.providerLabel).toBe('deterministic-engine');
    expect(noKeyOutcome.fallbackReason).toContain('AI_API_KEY');
    expect(noKeyOutcome.results.length).toBeGreaterThan(0);

    // 2. Provider HTTP 500 error
    const failingFetch = vi.fn().mockResolvedValue(new Response('Server error', { status: 500 }));
    const failingProvider = new AiProviderService(
      {
        provider: 'openai-compatible',
        apiKey: 'sk-test-key',
        model: 'gpt-4o-mini',
        baseUrl: 'https://api.openai.com/v1',
        timeoutMs: 3000
      },
      failingFetch
    );
    const failedOutcome = await failingProvider.generateRecommendations({
      summary,
      ecosystem: 'squad-dine'
    });
    expect(failedOutcome.mode).toBe('deterministic-fallback');
    expect(failedOutcome.fallbackReason).toContain('HTTP 500');

    // 3. Valid AI response enriches rankings & explanations
    const validFetch = vi.fn().mockImplementation(async (_url, init) => {
      const sent = JSON.parse(String(init?.body));
      const userMsg = JSON.parse(sent.messages[1].content);
      const firstCandidateId = userMsg.safeCandidates[0].id as string;

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  recommendations: [
                    {
                      id: firstCandidateId,
                      overallCompatibilityScore: 94,
                      fairnessScore: 91,
                      reasons: ['AI verified alignment with Mexican preference and $25 budget.'],
                      compromises: []
                    }
                  ]
                })
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const workingAi = new AiProviderService(
      {
        provider: 'openai-compatible',
        apiKey: 'sk-test-key',
        model: 'gpt-4o-mini',
        baseUrl: 'https://api.openai.com/v1',
        timeoutMs: 3000
      },
      validFetch
    );
    const aiOutcome = await workingAi.generateRecommendations({
      summary,
      ecosystem: 'squad-order'
    });
    expect(aiOutcome.mode).toBe('ai');
    expect(aiOutcome.providerLabel).toBe('openai-compatible:gpt-4o-mini');
    expect(aiOutcome.fallbackReason).toBeNull();
    expect(aiOutcome.results[0].overallCompatibilityScore).toBe(94);
  });
});
