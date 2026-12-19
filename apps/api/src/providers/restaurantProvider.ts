import type {
  RestaurantDto,
  RestaurantProviderMetaDto,
  RestaurantSearchParams
} from '@squadchoice/shared';
import { env } from '../config/env.js';
import { DEMO_RESTAURANTS } from './demoRestaurants.js';

export interface RestaurantProviderResult {
  restaurants: RestaurantDto[];
  provider: RestaurantProviderMetaDto;
}

export interface RestaurantProvider {
  readonly providerId: string;
  searchRestaurants(params: RestaurantSearchParams): Promise<RestaurantProviderResult>;
  getRestaurantById(restaurantId: string): Promise<{
    restaurant: RestaurantDto | null;
    provider: RestaurantProviderMetaDto;
  }>;
}

export type RestaurantFetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

function sanitizeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return /^https?:\/\/.+/i.test(trimmed) ? trimmed : null;
}

function normalizeExternalRestaurant(
  entry: unknown,
  providerId: string
): RestaurantDto | null {
  if (!entry || typeof entry !== 'object') return null;
  const candidate = entry as RestaurantDto;
  if (typeof candidate.id !== 'string' || typeof candidate.name !== 'string') {
    return null;
  }
  return {
    ...candidate,
    providerId,
    isDemoData: false,
    sourceLabel:
      typeof candidate.sourceLabel === 'string' && candidate.sourceLabel.trim()
        ? candidate.sourceLabel
        : 'External Restaurant API',
    reservationHandoff: candidate.reservationHandoff
      ? {
          ...candidate.reservationHandoff,
          websiteUrl: sanitizeHttpUrl(candidate.reservationHandoff.websiteUrl),
          bookingUrl: sanitizeHttpUrl(candidate.reservationHandoff.bookingUrl)
        }
      : {
          supportsExternalBooking: false,
          bookingProviderName: null,
          bookingUrl: null,
          phone: null,
          websiteUrl: null,
          handoffNotice: 'Contact venue directly.'
        }
  };
}

export class DemoRestaurantProvider implements RestaurantProvider {
  public readonly providerId = 'demo-curated-provider';

  private getMeta(message: string | null = null): RestaurantProviderMetaDto {
    return {
      providerId: this.providerId,
      mode: 'demo',
      label: 'Demo Restaurant Catalog (Simulated Data)',
      isDemo: true,
      message:
        message ??
        'No live restaurant API key is configured. Displaying clearly labelled demo restaurants, ratings, offers, and sample booking links.'
    };
  }

  public async searchRestaurants(
    _params: RestaurantSearchParams
  ): Promise<RestaurantProviderResult> {
    return {
      restaurants: DEMO_RESTAURANTS.map((r) => ({ ...r })),
      provider: this.getMeta()
    };
  }

  public async getRestaurantById(restaurantId: string): Promise<{
    restaurant: RestaurantDto | null;
    provider: RestaurantProviderMetaDto;
  }> {
    const found = DEMO_RESTAURANTS.find((r) => r.id === restaurantId) ?? null;
    return {
      restaurant: found ? { ...found } : null,
      provider: this.getMeta()
    };
  }
}

export interface ExternalProviderConfig {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
}

/**
 * Backend-only adapter for an external REST restaurant API.
 * Never exposes API keys to the client and fails safely when unavailable or timed out.
 */
export class ExternalRestRestaurantProvider implements RestaurantProvider {
  public readonly providerId = 'external-rest-provider';

  constructor(
    private readonly config: ExternalProviderConfig,
    private readonly fetchImpl: RestaurantFetchLike = fetch
  ) {}

  private buildUnavailableMeta(message: string): RestaurantProviderMetaDto {
    return {
      providerId: this.providerId,
      mode: 'unavailable',
      label: 'External Restaurant API',
      isDemo: false,
      message
    };
  }

  public async searchRestaurants(
    params: RestaurantSearchParams
  ): Promise<RestaurantProviderResult> {
    if (!this.config.apiKey || !this.config.baseUrl) {
      return {
        restaurants: [],
        provider: this.buildUnavailableMeta(
          'External restaurant API credentials or base URL are missing on the server.'
        )
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const url = new URL('/restaurants/search', this.config.baseUrl);
      if (params.query) url.searchParams.set('q', params.query);
      if (params.locationArea) url.searchParams.set('location', params.locationArea);
      if (params.cuisine) url.searchParams.set('cuisine', params.cuisine);
      if (params.maxBudgetPerPerson !== undefined) {
        url.searchParams.set('maxBudget', String(params.maxBudgetPerPerson));
      }
      if (params.maxDistanceKm !== undefined) {
        url.searchParams.set('maxDistanceKm', String(params.maxDistanceKm));
      }

      const response = await this.fetchImpl(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`
        },
        signal: controller.signal
      });

      if (!response.ok) {
        return {
          restaurants: [],
          provider: this.buildUnavailableMeta(
            `External restaurant provider responded with HTTP ${response.status}.`
          )
        };
      }

      const rawData = (await response.json()) as { restaurants?: unknown[] };
      const rawList = Array.isArray(rawData?.restaurants) ? rawData.restaurants : [];
      const restaurants = rawList
        .map((entry) => normalizeExternalRestaurant(entry, this.providerId))
        .filter((item): item is RestaurantDto => item !== null);

      return {
        restaurants,
        provider: {
          providerId: this.providerId,
          mode: 'live',
          label: 'External Restaurant API',
          isDemo: false,
          message:
            restaurants.length === 0
              ? 'External provider returned no matching restaurants.'
              : null
        }
      };
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === 'AbortError';
      return {
        restaurants: [],
        provider: this.buildUnavailableMeta(
          isTimeout
            ? `External restaurant API timed out after ${this.config.timeoutMs}ms.`
            : 'External restaurant API request failed.'
        )
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async getRestaurantById(restaurantId: string): Promise<{
    restaurant: RestaurantDto | null;
    provider: RestaurantProviderMetaDto;
  }> {
    if (!this.config.apiKey || !this.config.baseUrl) {
      return {
        restaurant: null,
        provider: this.buildUnavailableMeta(
          'External restaurant API credentials or base URL are missing on the server.'
        )
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const url = new URL(
        `/restaurants/${encodeURIComponent(restaurantId)}`,
        this.config.baseUrl
      );
      const response = await this.fetchImpl(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`
        },
        signal: controller.signal
      });

      if (response.status === 404) {
        return {
          restaurant: null,
          provider: {
            providerId: this.providerId,
            mode: 'live',
            label: 'External Restaurant API',
            isDemo: false,
            message: null
          }
        };
      }

      if (!response.ok) {
        return {
          restaurant: null,
          provider: this.buildUnavailableMeta(
            `External restaurant provider responded with HTTP ${response.status}.`
          )
        };
      }

      const rawData = (await response.json()) as { restaurant?: unknown };
      const validItem = normalizeExternalRestaurant(rawData?.restaurant, this.providerId);
      return {
        restaurant: validItem,
        provider: {
          providerId: this.providerId,
          mode: 'live',
          label: 'External Restaurant API',
          isDemo: false,
          message: null
        }
      };
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === 'AbortError';
      return {
        restaurant: null,
        provider: this.buildUnavailableMeta(
          isTimeout
            ? `External restaurant API timed out after ${this.config.timeoutMs}ms.`
            : 'External restaurant API request failed.'
        )
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createConfiguredRestaurantProvider(): RestaurantProvider {
  if (
    env.RESTAURANT_PROVIDER === 'external-rest' &&
    env.RESTAURANT_API_KEY.trim().length > 0 &&
    env.RESTAURANT_API_BASE_URL.trim().length > 0
  ) {
    return new ExternalRestRestaurantProvider({
      apiKey: env.RESTAURANT_API_KEY.trim(),
      baseUrl: env.RESTAURANT_API_BASE_URL.trim().replace(/\/$/, ''),
      timeoutMs: env.RESTAURANT_API_TIMEOUT_MS
    });
  }

  return new DemoRestaurantProvider();
}
