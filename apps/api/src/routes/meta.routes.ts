import { Router } from 'express';
import { PRODUCT_IDENTITY, SQUAD_MODULES, type PlatformMetaData } from '@squadchoice/shared';
import { sendSuccess } from '../utils/apiResponse.js';

export const metaRouter = Router();

metaRouter.get('/', (req, res) => {
  const data: PlatformMetaData = {
    product: PRODUCT_IDENTITY,
    modules: SQUAD_MODULES,
    phase: {
      part: 6,
      label: 'SquadPay Split Allocation Engine, Auditable Ledger & Simulated Checkout',
      implementedCapabilities: [
        'Frontend & backend TypeScript workspace foundation',
        'Client-side routing & reusable design system',
        'Express REST API structure & PostgreSQL migrations',
        'User authentication (register, login, logout, persistent sessions)',
        'User dietary profiles & group management with HOST/MEMBER roles',
        'SquadAI group preference aggregation & hard-constraint filtering',
        'Fairness-aware recommendation scoring with AI & deterministic fallback',
        'Reusable single-choice group voting sessions with live results',
        'SquadDine dining plan creation, restaurant discovery & modular provider interface',
        'SquadAI restaurant shortlist, cost estimation & external reservation handoff',
        'SquadOrder group order lifecycle, menu discovery, shared carts, cost breakdown & tracking',
        'SquadPay split allocation engine (Host Pays, Equal Split, Item-wise), append-only ledger & demo checkout simulation'
      ],
      upcomingCapabilities: [
        'Authorized live payment gateway integration (explicit configuration required)'
      ]
    }
  };

  sendSuccess(req, res, data);
});
