import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { MemberGroupPreferenceDto } from '@squadchoice/shared';
import { buildGroupPreferenceSummary } from '../engine/constraints.js';
import {
  calculateOrderCostBreakdown,
  SHARED_DELIVERY_FEE_USD,
  SHARED_PACKAGING_FEE_USD
} from '../engine/orderCost.js';
import { evaluateOrderMenuRecommendations } from '../engine/scoring.js';
import { DEMO_MENUS_BY_RESTAURANT } from '../providers/demoMenus.js';
import { DEMO_RESTAURANTS } from '../providers/demoRestaurants.js';
import { filterMenuCategories } from '../services/orderMenu.service.js';

function makeMember(
  overrides: Partial<MemberGroupPreferenceDto> & { userId: string; fullName: string }
): MemberGroupPreferenceDto {
  return {
    groupId: '00000000-0000-4000-8000-000000000005',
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

describe('Part 5 — SquadOrder Engine: Menu Filters, Shared Cost Breakdown & SquadAI Picks', () => {
  it('filters menu categories by search query, dietary flags, price, and availability', () => {
    const categories = DEMO_MENUS_BY_RESTAURANT['demo-olive-courtyard'];
    const filtered = filterMenuCategories(categories, {
      veganOnly: true,
      maxPrice: 16,
      availableOnly: true
    });

    const items = filtered.flatMap((c) => c.items);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.isVegan).toBe(true);
      expect(item.price).toBeLessThanOrEqual(16);
      expect(item.isAvailable).toBe(true);
    }
  });

  it('calculates order cost breakdown without double-counting shared delivery or packaging charges', () => {
    const olive = DEMO_RESTAURANTS.find((r) => r.id === 'demo-olive-courtyard')!;

    // Empty cart -> $0 across all fees
    const empty = calculateOrderCostBreakdown({
      orderId: 'order-empty',
      restaurant: olive,
      fulfillmentType: 'DELIVERY',
      participantSubtotals: [0, 0]
    });
    expect(empty.finalEstimatedTotal).toBe(0);
    expect(empty.estimatedDeliveryFee).toBe(0);

    // 3 participants totaling $50 -> delivery fee $4.99 applied ONCE, packaging $1.50 ONCE
    const delivery = calculateOrderCostBreakdown({
      orderId: 'order-del',
      restaurant: olive,
      fulfillmentType: 'DELIVERY',
      participantSubtotals: [15.5, 18.0, 16.5]
    });
    expect(delivery.itemSubtotal).toBe(50);
    expect(delivery.estimatedTax).toBe(4.25); // 8.5% of 50
    expect(delivery.estimatedDeliveryFee).toBe(SHARED_DELIVERY_FEE_USD);
    expect(delivery.packagingFee).toBe(SHARED_PACKAGING_FEE_USD);
    expect(delivery.discountAmount).toBe(5); // 10% demo offer on $50
    expect(delivery.finalEstimatedTotal).toBe(55.74);

    // Pickup -> $0 delivery fee
    const pickup = calculateOrderCostBreakdown({
      orderId: 'order-pick',
      restaurant: olive,
      fulfillmentType: 'PICKUP',
      participantSubtotals: [20, 30]
    });
    expect(pickup.estimatedDeliveryFee).toBe(0);
    expect(pickup.finalEstimatedTotal).toBe(50.75);
  });

  it('evaluates group-safe and personal menu recommendations respecting allergies and budgets', () => {
    const summary = buildGroupPreferenceSummary({
      groupId: 'g-order-1',
      groupName: 'Order Crew',
      groupMaxBudgetPerPerson: 30,
      members: [
        makeMember({
          userId: 'u1',
          fullName: 'Maya Host',
          role: 'HOST',
          dietaryStyle: 'omnivore',
          maxIndividualBudget: 25
        }),
        makeMember({
          userId: 'u2',
          fullName: 'Sam Vegan',
          dietaryStyle: 'vegan',
          foodAllergies: ['Dairy'],
          dietaryRestrictions: ['Dairy-Free'],
          maxIndividualBudget: 18
        })
      ]
    });

    const saffronMenu = DEMO_MENUS_BY_RESTAURANT['demo-saffron-veranda'];
    const recs = evaluateOrderMenuRecommendations({
      categories: saffronMenu,
      summary,
      memberUserId: 'u1',
      maxIndividualBudget: 20
    });

    // Group-safe items must satisfy Sam's vegan + dairy-free constraints & <= $18
    expect(recs.groupSafeMenuItems.length).toBeGreaterThan(0);
    for (const item of recs.groupSafeMenuItems) {
      expect(item.allergens).not.toContain('Dairy');
      expect(item.price).toBeLessThanOrEqual(18);
    }

    // Personal items for Maya can include Dairy & non-veg items up to $20
    expect(recs.personalMenuItems.some((i) => i.menuItemId === 'item-saffron-butter-chicken')).toBe(
      true
    );
  });

  it('validates 004_part5_squadorder.sql contains all 10 relational SquadOrder tables', async () => {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const sqlPath = path.resolve(__dirname, '../db/migrations/004_part5_squadorder.sql');
    const sql = await fs.readFile(sqlPath, 'utf8');

    const expectedTables = [
      'restaurant_menu_categories',
      'restaurant_menu_items',
      'menu_item_customizations',
      'group_orders',
      'order_participants',
      'order_cart_items',
      'order_cart_item_customizations',
      'order_cost_breakdowns',
      'order_status_history',
      'delivery_tracking_events'
    ];
    for (const tbl of expectedTables) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${tbl}`);
    }
  });
});
