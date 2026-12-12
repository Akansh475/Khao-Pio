import { Router } from 'express';
import { PRODUCT_IDENTITY, SQUAD_MODULES, type PlatformMetaData } from '@squadchoice/shared';
import { sendSuccess } from '../utils/apiResponse.js';

export const metaRouter = Router();

metaRouter.get('/', (req, res) => {
  const data: PlatformMetaData = {
    product: PRODUCT_IDENTITY,
    modules: SQUAD_MODULES,
    phase: {
      part: 2,
      label: 'Authentication, Profiles & Group Management',
      implementedCapabilities: [
        'Frontend & backend TypeScript workspace foundation',
        'Client-side routing & reusable design system',
        'Express REST API structure & PostgreSQL migrations',
        'User authentication (register, login, logout, persistent sessions)',
        'User dietary profiles & group management with HOST/MEMBER roles'
      ],
      upcomingCapabilities: [
        'SquadDine restaurant discovery integrations',
        'SquadOrder group cart workflows',
        'SquadAI shared decision engine',
        'SquadPay payment orchestration'
      ]
    }
  };

  sendSuccess(req, res, data);
});
