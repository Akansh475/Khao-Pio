import type {
  RestaurantDto,
  RestaurantProviderMetaDto,
  RestaurantSearchParams,
  RestaurantSearchResultDto
} from '@squadchoice/shared';
import { matchesAllergyToken } from '../engine/scoring.js';
import {
  createConfiguredRestaurantProvider,
  type RestaurantProvider
} from '../providers/restaurantProvider.js';
import { AppError } from '../utils/apiResponse.js';

export interface RestaurantCacheStore {
  upsertCachedRestaurants(restaurants: RestaurantDto[]): Promise<void>;
  getCachedRestaurantById(restaurantId: string): Promise<RestaurantDto | null>;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function filterRestaurants(
  restaurants: RestaurantDto[],
  params: RestaurantSearchParams
): RestaurantDto[] {
  return restaurants.filter((restaurant) => {
    if (params.query && params.query.trim().length > 0) {
      const q = normalize(params.query);
      const haystack = [
        restaurant.name,
        restaurant.description,
        restaurant.cuisine,
        ...restaurant.cuisines,
        restaurant.category,
        restaurant.locationArea
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (
      params.locationArea &&
      params.locationArea.trim().length > 0 &&
      normalize(params.locationArea) !== 'all' &&
      normalize(params.locationArea) !== 'any'
    ) {
      const loc = normalize(params.locationArea);
      if (
        !normalize(restaurant.locationArea).includes(loc) &&
        !normalize(restaurant.address).includes(loc)
      ) {
        return false;
      }
    }

    if (
      params.cuisine &&
      params.cuisine.trim().length > 0 &&
      normalize(params.cuisine) !== 'all'
    ) {
      const targetCuisine = normalize(params.cuisine);
      const matchesCuisine =
        normalize(restaurant.cuisine) === targetCuisine ||
        restaurant.cuisines.some((c) => normalize(c) === targetCuisine);
      if (!matchesCuisine) return false;
    }

    if (
      params.maxBudgetPerPerson !== undefined &&
      Number.isFinite(params.maxBudgetPerPerson) &&
      restaurant.estimatedPricePerPerson > params.maxBudgetPerPerson
    ) {
      return false;
    }

    if (
      params.minRating !== undefined &&
      Number.isFinite(params.minRating) &&
      (restaurant.rating === null || restaurant.rating < params.minRating)
    ) {
      return false;
    }

    if (
      params.maxDistanceKm !== undefined &&
      Number.isFinite(params.maxDistanceKm) &&
      restaurant.distanceKm !== null &&
      restaurant.distanceKm > params.maxDistanceKm
    ) {
      return false;
    }

    if (
      params.dietaryStyle &&
      !restaurant.dietaryCompatibility.supportedDietaryStyles.includes(params.dietaryStyle)
    ) {
      return false;
    }

    if (
      params.vegetarianFriendlyOnly &&
      !restaurant.dietaryCompatibility.vegetarianFriendlyVerified
    ) {
      return false;
    }

    if (params.requiredRestrictions && params.requiredRestrictions.length > 0) {
      const supported = new Set(
        restaurant.dietaryCompatibility.supportedRestrictions.map(normalize)
      );
      for (const reqRestriction of params.requiredRestrictions) {
        if (!supported.has(normalize(reqRestriction))) {
          return false;
        }
      }
    }

    if (params.excludedAllergens && params.excludedAllergens.length > 0) {
      for (const allergy of params.excludedAllergens) {
        const hasAllergen = restaurant.dietaryCompatibility.allergenWarnings.some((warning) =>
          matchesAllergyToken(allergy, warning)
        );
        if (hasAllergen) return false;
      }
    }

    return true;
  });
}

export class RestaurantDiscoveryService {
  constructor(
    private readonly getStore: (() => RestaurantCacheStore) | null = null,
    private readonly provider: RestaurantProvider = createConfiguredRestaurantProvider()
  ) {}

  private async tryCacheRestaurants(restaurants: RestaurantDto[]): Promise<void> {
    if (!this.getStore || restaurants.length === 0) return;
    try {
      const store = this.getStore();
      await store.upsertCachedRestaurants(restaurants);
    } catch {
      // Cache persistence is best-effort if DB is unconfigured for public discovery
    }
  }

  private async tryGetCachedRestaurant(restaurantId: string): Promise<RestaurantDto | null> {
    if (!this.getStore) return null;
    try {
      const store = this.getStore();
      return await store.getCachedRestaurantById(restaurantId);
    } catch {
      return null;
    }
  }

  public async search(params: RestaurantSearchParams): Promise<RestaurantSearchResultDto> {
    const providerResult = await this.provider.searchRestaurants(params);

    if (providerResult.provider.mode === 'unavailable') {
      return {
        restaurants: [],
        totalCount: 0,
        provider: providerResult.provider
      };
    }

    await this.tryCacheRestaurants(providerResult.restaurants);

    const filtered = filterRestaurants(providerResult.restaurants, params);

    const sorted = filtered.slice().sort((a, b) => {
      const ratingDiff = (b.rating ?? 0) - (a.rating ?? 0);
      if (ratingDiff !== 0) return ratingDiff;
      return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
    });

    return {
      restaurants: sorted,
      totalCount: sorted.length,
      provider: providerResult.provider
    };
  }

  public async getRestaurantById(restaurantId: string): Promise<{
    restaurant: RestaurantDto;
    provider: RestaurantProviderMetaDto;
  }> {
    const providerRes = await this.provider.getRestaurantById(restaurantId);

    if (providerRes.restaurant) {
      await this.tryCacheRestaurants([providerRes.restaurant]);
      return {
        restaurant: providerRes.restaurant,
        provider: providerRes.provider
      };
    }

    const cached = await this.tryGetCachedRestaurant(restaurantId);
    if (cached) {
      return {
        restaurant: cached,
        provider: providerRes.provider
      };
    }

    if (providerRes.provider.mode === 'unavailable') {
      throw new AppError(
        providerRes.provider.message ?? 'Restaurant provider is currently unavailable.',
        503,
        'RESTAURANT_PROVIDER_UNAVAILABLE'
      );
    }

    throw new AppError('Restaurant not found.', 404, 'RESTAURANT_NOT_FOUND');
  }
}
