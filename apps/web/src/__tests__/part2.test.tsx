import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AuthUserDto, GroupDetailDto } from '@squadchoice/shared';
import { AppRoutes } from '../App';

const MOCK_USER: AuthUserDto = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'alex@squadchoice.dev',
  createdAt: '2026-12-12T10:00:00.000Z',
  profile: {
    fullName: 'Alex Rivera',
    avatarUrl: 'preset:coral',
    foodBudget: 30,
    dietaryPreferences: ['Vegetarian'],
    favouriteCuisines: ['Indian', 'Italian'],
    foodRestrictions: ['Peanut Allergy'],
    updatedAt: '2026-12-12T10:00:00.000Z'
  }
};

const MOCK_GROUP: GroupDetailDto = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Friday Dinner Crew',
  description: 'Weekly neighborhood eats',
  maxBudgetPerPerson: 40,
  currentUserRole: 'HOST',
  host: {
    userId: MOCK_USER.id,
    fullName: MOCK_USER.profile.fullName,
    avatarUrl: MOCK_USER.profile.avatarUrl
  },
  memberCount: 2,
  members: [
    {
      userId: MOCK_USER.id,
      role: 'HOST',
      joinedAt: '2026-12-12T10:00:00.000Z',
      profile: MOCK_USER.profile
    },
    {
      userId: '33333333-3333-4333-8333-333333333333',
      role: 'MEMBER',
      joinedAt: '2026-12-12T10:05:00.000Z',
      profile: {
        fullName: 'Sam Member',
        avatarUrl: 'preset:sage',
        foodBudget: 25,
        dietaryPreferences: ['Halal'],
        favouriteCuisines: ['Japanese'],
        foodRestrictions: ['Shellfish Allergy'],
        updatedAt: '2026-12-12T10:05:00.000Z'
      }
    }
  ],
  invitations: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      groupId: '22222222-2222-4222-8222-222222222222',
      code: 'SQD-ABCD-1234',
      isActive: true,
      usesCount: 1,
      maxUses: null,
      expiresAt: null,
      createdAt: '2026-12-12T10:00:00.000Z'
    }
  ],
  createdAt: '2026-12-12T10:00:00.000Z',
  updatedAt: '2026-12-12T10:05:00.000Z'
};

function apiResponse<T>(data: T, status = 200) {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      error: null,
      meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
    }),
    { status, headers: { 'Content-Type': 'application/json' } }
  );
}

describe('Part 2 — Auth, Profile & Group Dashboard UI', () => {
  it('redirects unauthenticated users from protected /groups route to /login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          data: null,
          error: { code: 'UNAUTHORIZED', message: 'Not signed in' },
          meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <MemoryRouter initialEntries={['/groups']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Welcome back to the table' })
    ).toBeInTheDocument();
  });

  it('validates login inputs and signs in a user to the groups workspace', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            success: false,
            data: null,
            error: { code: 'UNAUTHORIZED', message: 'Not signed in' },
            meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/auth/login') && init?.method === 'POST') {
        return apiResponse({ user: MOCK_USER });
      }

      if (url.endsWith('/groups')) {
        return apiResponse({ groups: [] });
      }

      return apiResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const signInHeading = await screen.findByRole('heading', {
      name: 'Welcome back to the table'
    });
    expect(signInHeading).toBeInTheDocument();

    // Submit empty form -> inline validation errors
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email address is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();

    // Fill valid credentials and submit
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'alex@squadchoice.dev' }
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'Password123' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByRole('heading', { name: 'Your dining groups' })
    ).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('renders the group dashboard with budget, host, members, preferences, and invite copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.endsWith('/auth/me')) {
        return apiResponse({ user: MOCK_USER });
      }

      if (url.endsWith(`/groups/${MOCK_GROUP.id}`)) {
        return apiResponse({ group: MOCK_GROUP });
      }

      return apiResponse({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${MOCK_GROUP.id}`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Friday Dinner Crew' })
    ).toBeInTheDocument();
    expect(screen.getByText('$40')).toBeInTheDocument();
    expect(screen.getByText('Group Host')).toBeInTheDocument();
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument();
    expect(screen.getByText('Sam Member')).toBeInTheDocument();
    expect(screen.getByText('Shellfish Allergy')).toBeInTheDocument();
    expect(screen.getByText('Peanut Allergy')).toBeInTheDocument();
    expect(screen.getAllByText('SQD-ABCD-1234').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Copy Invite Link/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining('/join/SQD-ABCD-1234')
      );
    });
  });

  it('updates user profile preferences on /profile', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.endsWith('/auth/me')) {
        return apiResponse({ user: MOCK_USER });
      }

      if (url.endsWith('/users/me') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body));
        return apiResponse({
          user: {
            ...MOCK_USER,
            profile: {
              ...MOCK_USER.profile,
              ...body
            }
          }
        });
      }

      return apiResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Alex Rivera' })
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Alex Rivera Updated' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));

    expect(
      await screen.findByText(/Profile saved\./i)
    ).toBeInTheDocument();
  });
});
