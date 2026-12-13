import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import type { MemberGroupPreferenceDto } from '@squadchoice/shared';
import { buildGroupPreferenceSummary } from '../engine/constraints.js';
import { calculateDiningCostEstimate } from '../engine/costEstimation.js';
import { evaluateRestaurantShortlist } from '../engine/scoring.js';
import { DEMO_RESTAURANTS } from '../providers/demoRestaurants.js';
import { ExternalRestRestaurantProvider } from '../providers/restaurantProvider.js';
import { filterRestaurants, RestaurantDiscoveryService } from '../services/restaurantDiscovery.service.js';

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
    updatedAt: '2026-12-13T10:00:00.000Z',
    ...overrides
  };
}

describe('Part 4 — SquadDine Engine, Discovery Filters, Cost Estimation & Provider Handling', () => {
  it('filters demo restaurants by cuisine, budget, rating, distance, and dietary compatibility', () => {
    const filtered = filterRestaurants([...DEMO_RESTAURANTS], {
      cuisine: 'Mediterranean',
      maxBudgetPerPerson: 25,
      minRating: 4.5,
      maxDistanceKm: 3,
      dietaryStyle: 'vegan',
      vegetarianFriendlyOnly: true
    });

    expect(filtered.length).toBeGreaterThan(0);
    for (const r of filtered) {
      expect(r.isDemoData).toBe(true);
      expect(r.estimatedPricePerPerson).toBeLessThanOrEqual(25);
      expect(r.rating).toBeGreaterThanOrEqual(4.5);
      expect(r.distanceKm).toBeLessThanOrEqual(3);
      expect(r.dietaryCompatibility.vegetarianFriendlyVerified).toBe(true);
      expect(r.dietaryCompatibility.supportedDietaryStyles).toContain('vegan');
    }
  });

  it('enforces dietary, allergy, budget, and distance hard constraints in SquadAI restaurant shortlisting', () => {
    const summary = buildGroupPreferenceSummary({
      groupId: 'g-dine-1',
      groupName: 'Allergy & Vegan Crew',
      groupMaxBudgetPerPerson: 40,
      members: [
        makeMember({
          userId: 'u1',
          fullName: 'Maya Host',
          role: 'HOST',
          dietaryStyle: 'omnivore',
          preferredCuisines: ['Thai', 'Japanese', 'Mediterranean'],
          maxIndividualBudget: 35
        }),
        makeMember({
          userId: 'u2',
          fullName: 'Sam Member',
          dietaryStyle: 'vegan',
          foodAllergies: ['Peanut Allergy', 'Shellfish Allergy'],
          dietaryRestrictions: ['Dairy-Free'],
          dislikedIngredients: ['Olives'],
          preferredCuisines: ['Mediterranean'],
          maxIndividualBudget: 23
        })
      ]
    });

    const shortlist = evaluateRestaurantShortlist({
      restaurants: DEMO_RESTAURANTS,
      summary,
      planMaxBudgetPerPerson: 22,
      maxDistanceKm: 5,
      partySize: 4,
      maxResults: 6
    });

    expect(shortlist.length).toBeGreaterThan(0);
    for (const item of shortlist) {
      expect(item.hardConstraintsPassed).toBe(true);
      // Plan budget (22) is tighter than Sam's 23 and group's 40
      expect(item.restaurant.estimatedPricePerPerson).toBeLessThanOrEqual(22);
      expect(item.restaurant.distanceKm ?? 0).toBeLessThanOrEqual(5);
      // Thai (Peanut) and Japanese (Shellfish) and Dairy-containing Indian/Italian must be excluded
      expect(item.restaurant.cuisine).not.toBe('Thai');
      expect(item.restaurant.cuisine).not.toBe('Japanese');
      expect(item.reasons.length).toBeGreaterThan(0);
      expect(item.excludedAllergens).toEqual(['Peanut Allergy', 'Shellfish Allergy']);
    }

    // Olive & Ember has Olives which Sam dislikes -> should explain compromise
    const oliveItem = shortlist.find((i) => i.restaurant.id === 'demo-olive-courtyard');
    if (oliveItem) {
      expect(oliveItem.compromises.some((c) => /Olives/i.test(c))).toBe(true);
    }
  });

  it('computes transparent per-person and group cost estimates with discounts and assumptions', () => {
    const saffron = DEMO_RESTAURANTS.find((r) => r.id === 'demo-saffron-veranda')!;
    const estimate = calculateDiningCostEstimate(saffron, 4);

    // Food $21, 8.5% tax = $1.79, 10% service = $2.10, $12 flat / 4 = $3.00 discount -> $21.89
    expect(estimate.foodCostPerPerson).toBe(21);
    expect(estimate.taxAmountPerPerson).toBe(1.79);
    expect(estimate.serviceChargePerPerson).toBe(2.1);
    expect(estimate.discountPerPerson).toBe(3);
    expect(estimate.totalEstimatedPerPerson).toBe(21.89);
    expect(estimate.estimatedGroupTotal).toBe(87.56);
    expect(estimate.isEstimate).toBe(true);
    expect(estimate.isDemoEstimate).toBe(true);
    expect(estimate.assumptions.some((a) => /SquadPay/i.test(a))).toBe(true);
  });

  it('handles external provider HTTP errors, timeouts, and empty results gracefully', async () => {
    const errorFetch = vi.fn().mockResolvedValue(new Response('Upstream error', { status: 502 }));
    const failingProvider = new ExternalRestRestaurantProvider(
      { apiKey: 'test-key', baseUrl: 'https://places.example.test', timeoutMs: 2000 },
      errorFetch
    );
    const serviceFromError = new RestaurantDiscoveryService(null, failingProvider);
    const errorResult = await serviceFromError.search({ query: 'taco' });
    expect(errorResult.restaurants).toEqual([]);
    expect(errorResult.provider.mode).toBe('unavailable');
    expect(errorResult.provider.message).toContain('HTTP 502');

    const abortError = new Error('Timed out');
    abortError.name = 'AbortError';
    const timeoutFetch = vi.fn().mockRejectedValue(abortError);
    const timeoutProvider = new ExternalRestRestaurantProvider(
      { apiKey: 'test-key', baseUrl: 'https://places.example.test', timeoutMs: 500 },
      timeoutFetch
    );
    const timeoutResult = await new RestaurantDiscoveryService(null, timeoutProvider).search({});
    expect(timeoutResult.restaurants).toEqual([]);
    expect(timeoutResult.provider.mode).toBe('unavailable');
    expect(timeoutResult.provider.message).toContain('timed out');

    const emptyFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ restaurants: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );
    const emptyProvider = new ExternalRestRestaurantProvider(
      { apiKey: 'test-key', baseUrl: 'https://places.example.test', timeoutMs: 2000 },
      emptyFetch
    );
    const emptyResult = await new RestaurantDiscoveryService(null, emptyProvider).search({});
    expect(emptyResult.restaurants).toEqual([]);
    expect(emptyResult.provider.mode).toBe('live');
    expect(emptyResult.provider.isDemo).toBe(false);
  });

  it('validates Part 4 PostgreSQL migration SQL defines expected tables and constraints', async () => {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const migrationPath = path.resolve(
      __dirname,
      '../db/migrations/003_part4_squaddine.sql'
    );
    const sql = await fs.readFile(migrationPath, 'utf8');

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS restaurant_cache');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS dining_plans');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS dining_shortlist_items');
    expect(sql).toContain('REFERENCES voting_sessions(id)');
    expect(sql).toContain('REFERENCES voting_options(id)');
    expect(sql).toContain('handoff_status');
  });
});
