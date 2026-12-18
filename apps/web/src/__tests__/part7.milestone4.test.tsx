import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUserDto, GroupDetailDto, GroupSummaryDto } from '@squadchoice/shared';
import { AppRoutes } from '../App';
import { ConfirmDialog, EmptyState, LoadingSkeleton, PageHeader, ThemeToggle } from '../components/ui';
import { Button } from '../components/ui/Button';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const MEMBER_ID = '11111111-1111-4111-8111-111111111112';
const GROUP_ID = '22222222-2222-4222-8222-222222222221';

const MOCK_HOST: AuthUserDto = {
  id: HOST_ID,
  email: 'host@squadchoice.dev',
  createdAt: '2026-12-13T10:00:00.000Z',
  profile: {
    fullName: 'Alex Host',
    avatarUrl: 'preset:coral',
    foodBudget: 35,
    dietaryPreferences: [],
    favouriteCuisines: ['Mediterranean'],
    foodRestrictions: [],
    updatedAt: '2026-12-13T10:00:00.000Z'
  }
};

const MOCK_GROUP_SUMMARY: GroupSummaryDto = {
  id: GROUP_ID,
  name: 'Design Review Crew',
  description: 'Weekly team dinner',
  maxBudgetPerPerson: 35,
  role: 'HOST',
  memberCount: 2,
  activeInvitationCode: 'SQD-DESG-1234',
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z',
  host: { userId: HOST_ID, fullName: 'Alex Host', avatarUrl: 'preset:coral' }
};

const MOCK_GROUP_DETAIL: GroupDetailDto = {
  id: GROUP_ID,
  name: 'Design Review Crew',
  description: 'Weekly team dinner',
  maxBudgetPerPerson: 35,
  currentUserRole: 'HOST',
  memberCount: 2,
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z',
  host: { userId: HOST_ID, fullName: 'Alex Host', avatarUrl: 'preset:coral' },
  members: [
    {
      userId: HOST_ID,
      role: 'HOST',
      joinedAt: '2026-12-13T10:00:00.000Z',
      profile: { ...MOCK_HOST.profile }
    },
    {
      userId: MEMBER_ID,
      role: 'MEMBER',
      joinedAt: '2026-12-13T10:05:00.000Z',
      profile: {
        fullName: 'Jamie Guest',
        avatarUrl: 'preset:cobalt',
        foodBudget: 30,
        dietaryPreferences: ['Vegetarian'],
        favouriteCuisines: ['Italian'],
        foodRestrictions: ['Sesame'],
        updatedAt: '2026-12-13T10:05:00.000Z'
      }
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
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }
  );
}

describe('Part 7 Milestone 4 — Design System, UI Primitives & Accessibility', () => {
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
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders PageHeader, EmptyState, LoadingSkeleton, and ConfirmDialog with accessible semantics', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();

    render(
      <MemoryRouter>
        <PageHeader
          title="Squad Workspace"
          subtitle="Manage your team dining workflows."
          actions={<Button type="button">New Plan</Button>}
        />
        <LoadingSkeleton cards={2} label="Loading squad data" />
        <EmptyState
          title="Nothing scheduled"
          description="Create a dining plan to begin."
          action={<Button type="button">Start Plan</Button>}
        />
        <ConfirmDialog
          open
          title="Confirm deletion"
          description="This action cannot be undone."
          confirmLabel="Delete"
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Squad Workspace' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading squad data' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Nothing scheduled' })).toBeInTheDocument();

    expect(screen.getByText('Confirm deletion')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('ThemeToggle exposes aria-pressed and switches data-theme attribute', () => {
    render(<ThemeToggle />);
    const toggle = screen.getByRole('button', { name: /Switch to dark mode/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    fireEvent.click(toggle);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(screen.getByRole('button', { name: /Switch to light mode/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('LoginPage password visibility toggle updates aria-pressed cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          data: null,
          error: { code: 'UNAUTHORIZED', message: 'No session' },
          meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const passwordInput = await screen.findByLabelText(/^Password$/i);
    const toggle = screen.getByRole('button', { name: /Show password/i });
    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: /Hide password/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('GroupDashboardPage opens ConfirmDialog for Disband Group and Remove member cleanly', async () => {
    let disbanded = false;
    let memberRemoved = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = init?.method ?? 'GET';

      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith('/groups') && method === 'GET') {
        return okJson({ groups: disbanded ? [] : [MOCK_GROUP_SUMMARY] });
      }
      if (url.endsWith(`/groups/${GROUP_ID}`) && method === 'GET') {
        return okJson({
          group: {
            ...MOCK_GROUP_DETAIL,
            members: memberRemoved
              ? MOCK_GROUP_DETAIL.members.filter((m) => m.userId !== MEMBER_ID)
              : MOCK_GROUP_DETAIL.members
          }
        });
      }
      if (url.endsWith(`/groups/${GROUP_ID}/dine/plans`)) return okJson({ plans: [] });
      if (url.endsWith(`/groups/${GROUP_ID}/order/orders`)) return okJson({ orders: [] });
      if (url.endsWith(`/groups/${GROUP_ID}/pay/sessions`)) return okJson({ sessions: [] });
      if (url.endsWith(`/groups/${GROUP_ID}/voting`)) return okJson({ sessions: [] });
      if (url.endsWith(`/groups/${GROUP_ID}/ai/recommendations`)) return okJson({ sessions: [] });

      if (url.endsWith(`/groups/${GROUP_ID}/members/${MEMBER_ID}`) && method === 'DELETE') {
        memberRemoved = true;
        return okJson({
          group: {
            ...MOCK_GROUP_DETAIL,
            members: MOCK_GROUP_DETAIL.members.filter((m) => m.userId !== MEMBER_ID)
          }
        });
      }

      if (url.endsWith(`/groups/${GROUP_ID}`) && method === 'DELETE') {
        disbanded = true;
        return okJson({ disbanded: true });
      }

      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_ID}`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Design Review Crew' })).toBeInTheDocument();

    // Remove member opens ConfirmDialog with Cancel first, then Remove Member confirms
    fireEvent.click(screen.getByRole('button', { name: /Remove member/i }));
    expect(screen.getByText('Remove squad member?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Member' }));

    await waitFor(() => {
      expect(memberRemoved).toBe(true);
    });

    // Disband group opens ConfirmDialog safely
    fireEvent.click(screen.getByRole('button', { name: /Disband Group/i }));
    expect(screen.getByText('Disband this group?')).toBeInTheDocument();
    const disbandButtons = screen.getAllByRole('button', { name: 'Disband Group' });
    fireEvent.click(disbandButtons[disbandButtons.length - 1]);

    await waitFor(() => {
      expect(disbanded).toBe(true);
    });
  });
});
