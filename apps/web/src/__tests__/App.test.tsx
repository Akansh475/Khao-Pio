import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

describe('SquadChoice Web Foundation', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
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

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            status: 'ok',
            service: '@squadchoice/api',
            version: '0.1.0',
            environment: 'test',
            uptimeSeconds: 12,
            database: {
              provider: 'postgresql',
              state: 'unconfigured',
              configured: false,
              poolMin: 2,
              poolMax: 10,
              ssl: false,
              message: 'PostgreSQL configuration ready.'
            }
          },
          error: null,
          meta: {
            timestamp: new Date().toISOString(),
            apiVersion: 'v1'
          }
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    });
  });

  it('renders the SquadChoice landing page with tagline and all four pillars', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: 'Good food. Better decisions. Together.' })
    ).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'SquadDine' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'SquadOrder' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'SquadAI' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'SquadPay' })).toBeInTheDocument();

    expect(await screen.findByText('Connected')).toBeInTheDocument();
  });

  it('routes cleanly to individual pillar preview pages', () => {
    render(
      <MemoryRouter initialEntries={['/ai']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: 'Shared AI decision engine.' })
    ).toBeInTheDocument();
  });

  it('renders 404 page for unknown routes', () => {
    render(
      <MemoryRouter initialEntries={['/unknown-route']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(screen.getByText(/404 • Route Not Found/i)).toBeInTheDocument();
  });
});
