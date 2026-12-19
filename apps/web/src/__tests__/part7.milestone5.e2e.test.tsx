import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUserDto, GroupDetailDto, GroupSummaryDto, RestaurantDto } from '@squadchoice/shared';
import { AppRoutes } from '../App';
import { ReservationHandoffCard } from '../components/dine/ReservationHandoffCard';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const GROUP_ID = '22222222-2222-4222-8222-222222222221';

const MOCK_USER: AuthUserDto = {
  id: HOST_ID,
  email: 'e2e@squadchoice.dev',
  createdAt: '2026-12-13T10:00:00.000Z',
  profile: {
    fullName: 'Maya Host',
    avatarUrl: 'preset:coral',
    foodBudget: 35,
    dietaryPreferences: ['Vegetarian'],
    favouriteCuisines: ['Mediterranean'],
    foodRestrictions: [],
    updatedAt: '2026-12-13T10:00:00.000Z'
  }
};

const MOCK_GROUP_SUMMARY: GroupSummaryDto = {
  id: GROUP_ID,
  name: 'Release Crew',
  description: 'Milestone 5 verification squad',
  maxBudgetPerPerson: 35,
  role: 'HOST',
  memberCount: 2,
  activeInvitationCode: 'SQD-M5E2-9999',
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z',
  host: { userId: HOST_ID, fullName: 'Maya Host', avatarUrl: 'preset:coral' }
};

const MOCK_GROUP_DETAIL: GroupDetailDto = {
  id: GROUP_ID,
  name: 'Release Crew',
  description: 'Milestone 5 verification squad',
  maxBudgetPerPerson: 35,
  currentUserRole: 'HOST',
  memberCount: 2,
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z',
  host: { userId: HOST_ID, fullName: 'Maya Host', avatarUrl: 'preset:coral' },
  members: [
    {
      userId: HOST_ID,
      role: 'HOST',
      joinedAt: '2026-12-13T10:00:00.000Z',
      profile: { ...MOCK_USER.profile }
    }
  ],
  invitations: []
};

function okJson(data: unknown): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      error: null,
      meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

describe('Part 7 Milestone 5 — Frontend Security & Lazy-Route E2E Journey', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    const store = new Map<string, string>();
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => {
          store.set(key, val);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
        clear: () => {
          store.clear();
        }
      }
    });
  });

  it('blocks unsafe javascript: URLs while allowing safe https:// URLs in ReservationHandoffCard', () => {
    const unsafeRestaurant: RestaurantDto = {
      id: 'unsafe-venue',
      externalId: 'unsafe-venue',
      providerId: 'external-rest',
      isDemoData: false,
      sourceLabel: 'External API',
      name: 'Malicious Test Venue',
      description: 'XSS probe',
      images: [],
      locationArea: 'Downtown',
      address: '100 Test Way',
      distanceKm: 1.0,
      cuisine: 'Italian',
      cuisines: ['Italian'],
      category: 'Bistro',
      priceTier: '$$',
      estimatedPricePerPerson: 24,
      rating: 4.5,
      reviewCount: 12,
      openingHours: '11:00 – 22:00',
      isOpenAtPreferredTime: true,
      offers: [],
      dietaryCompatibility: {
        vegetarianFriendlyVerified: true,
        veganOptionsVerified: true,
        supportedDietaryStyles: ['omnivore', 'vegetarian', 'vegan'],
        supportedRestrictions: [],
        allergenWarnings: [],
        keyIngredients: []
      },
      ambienceTags: ['Casual'],
      costProfile: {
        estimatedFoodCostPerPerson: 24,
        taxRatePercent: 8.5,
        serviceChargePercent: 10,
        assumptions: []
      },
      reservationHandoff: {
        supportsExternalBooking: true,
        bookingProviderName: 'Partner',
        bookingUrl: 'javascript:alert(1)',
        websiteUrl: 'https://safe-restaurant.example.com',
        phone: null,
        handoffNotice: 'External handoff'
      }
    };

    render(
      <ReservationHandoffCard
        restaurant={unsafeRestaurant}
        handoffStatus="NOT_STARTED"
        handoffOpenedAt={null}
        onHandoffAction={() => undefined}
        onCopyContact={() => undefined}
      />
    );

    const safeWebsite = screen.getByRole('link', { name: /Visit Venue Website/i });
    expect(safeWebsite).toHaveAttribute('href', 'https://safe-restaurant.example.com');
    expect(screen.queryByRole('link', { name: /Proceed to External Booking/i })).not.toBeInTheDocument();
  });

  it('completes protected redirect -> login -> lazy Group Dashboard -> Create Dining Plan group switch error guard', async () => {
    let authenticated = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) {
        return authenticated
          ? okJson({ user: MOCK_USER })
          : new Response(
              JSON.stringify({
                success: false,
                data: null,
                error: { code: 'UNAUTHORIZED', message: 'Not signed in' },
                meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
              }),
              { status: 401, headers: { 'Content-Type': 'application/json' } }
            );
      }
      if (url.endsWith('/auth/login')) {
        authenticated = true;
        return okJson({ user: MOCK_USER });
      }
      if (url.endsWith('/groups')) {
        return okJson({
          groups: [
            MOCK_GROUP_SUMMARY,
            {
              ...MOCK_GROUP_SUMMARY,
              id: '22222222-2222-4222-8222-222222222299',
              name: 'Broken Group'
            }
          ]
        });
      }
      if (url.endsWith(`/groups/${GROUP_ID}`)) {
        return okJson({ group: MOCK_GROUP_DETAIL });
      }
      if (url.endsWith('/groups/22222222-2222-4222-8222-222222222299')) {
        return new Response(
          JSON.stringify({
            success: false,
            data: null,
            error: { code: 'FORBIDDEN', message: 'Unable to access Broken Group details.' },
            meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/dine/plans')) return okJson({ plans: [] });
      if (url.endsWith('/order/orders')) return okJson({ orders: [] });
      if (url.endsWith('/pay/sessions')) return okJson({ sessions: [] });
      if (url.endsWith('/voting')) return okJson({ sessions: [] });
      if (url.endsWith('/ai/recommendations')) return okJson({ sessions: [] });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/dine/new']}>
        <AppRoutes />
      </MemoryRouter>
    );

    // Unauthenticated protected route redirects to LoginPage
    expect(await screen.findByRole('heading', { name: 'Welcome back to the table' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'e2e@squadchoice.dev' }
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'Password123' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    // Redirects through lazy-loaded CreateDiningPlanPage after login
    expect(
      await screen.findByRole(
        'heading',
        { name: /Create a Group Dining Plan/i },
        { timeout: 3000 }
      )
    ).toBeInTheDocument();

    // Switching to failing group must clear stale state and surface an error alert (no silent swallow)
    const select = await screen.findByLabelText(/^Group$/i);
    fireEvent.change(select, {
      target: { value: '22222222-2222-4222-8222-222222222299' }
    });

    await waitFor(() => {
      expect(screen.getByText(/Unable to access Broken Group details/i)).toBeInTheDocument();
    });
  });
});
