import { Router } from 'express';
import { PRODUCT_IDENTITY } from '@squadchoice/shared';
import { createRequireAuth } from '../middleware/auth.js';
import { resolveDataStore, type DataStore } from '../repositories/index.js';
import { AuthService } from '../services/auth.service.js';
import { GroupService } from '../services/group.service.js';
import { UserService } from '../services/user.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { createAuthRouter } from './auth.routes.js';
import { createGroupsRouter } from './groups.routes.js';
import { healthRouter } from './health.routes.js';
import { createInvitationsRouter } from './invitations.routes.js';
import { metaRouter } from './meta.routes.js';
import { createUsersRouter } from './users.routes.js';

export interface ApiRouterOptions {
  dataStore?: DataStore | null;
}

export function createApiV1Router(options: ApiRouterOptions = {}) {
  const router = Router();

  const getStore = () => resolveDataStore(options.dataStore);
  const requireAuth = createRequireAuth(getStore);

  const authService = new AuthService(getStore);
  const userService = new UserService(getStore);
  const groupService = new GroupService(getStore);

  router.get('/', (req, res) => {
    sendSuccess(req, res, {
      name: PRODUCT_IDENTITY.name,
      tagline: PRODUCT_IDENTITY.tagline,
      endpoints: {
        health: '/health',
        meta: '/meta',
        auth: '/auth',
        users: '/users',
        groups: '/groups',
        invitations: '/invitations'
      }
    });
  });

  router.use('/health', healthRouter);
  router.use('/meta', metaRouter);
  router.use('/auth', createAuthRouter(authService, requireAuth));
  router.use('/users', createUsersRouter(userService, requireAuth));
  router.use('/groups', createGroupsRouter(groupService, requireAuth));
  router.use('/invitations', createInvitationsRouter(groupService, requireAuth));

  return router;
}

export const apiV1Router = createApiV1Router();
