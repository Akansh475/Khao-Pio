import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';

describe('SquadChoice API v1 Foundation', () => {
  const app = createApp();

  it('returns service metadata on GET /api/v1', async () => {
    const response = await request(app).get('/api/v1');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.name).toBe('SquadChoice');
    expect(response.body.data.tagline).toBe('Good food. Better decisions. Together.');
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('returns health and database configuration status on GET /api/v1/health', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.service).toBe('@squadchoice/api');
    expect(response.body.data.database).toMatchObject({
      provider: 'postgresql',
      configured: false,
      state: 'unconfigured'
    });
  });

  it('returns product identity and all four core modules on GET /api/v1/meta', async () => {
    const response = await request(app).get('/api/v1/meta');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.product.name).toBe('SquadChoice');
    expect(response.body.data.modules).toHaveLength(4);
    expect(response.body.data.modules.map((m: { name: string }) => m.name)).toEqual([
      'SquadDine',
      'SquadOrder',
      'SquadAI',
      'SquadPay'
    ]);
  });

  it('returns structured 404 error for unknown endpoints', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('validates environment configuration with safe defaults', () => {
    const parsed = parseEnv({
      NODE_ENV: 'test',
      PORT: '4100',
      DB_SSL: 'true'
    });

    expect(parsed.PORT).toBe(4100);
    expect(parsed.DB_SSL).toBe(true);
    expect(parsed.API_PREFIX).toBe('/api/v1');
  });
});
