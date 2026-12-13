import { Router } from 'express';
import { PRODUCT_IDENTITY } from '@squadchoice/shared';
import { createRequireAuth } from '../middleware/auth.js';
import type { PaymentProvider } from '../providers/paymentProvider.js';
import type { RestaurantProvider } from '../providers/restaurantProvider.js';
import { resolveDataStore, type DataStore } from '../repositories/index.js';
import { AiProviderService } from '../services/aiProvider.service.js';
import { AuthService } from '../services/auth.service.js';
import { GroupService } from '../services/group.service.js';
import { OrderMenuService } from '../services/orderMenu.service.js';
import { RestaurantDiscoveryService } from '../services/restaurantDiscovery.service.js';
import { SquadAiService } from '../services/squadai.service.js';
import { SquadDineService } from '../services/squadDine.service.js';
import { SquadOrderService } from '../services/squadOrder.service.js';
import { SquadPayService } from '../services/squadPay.service.js';
import { UserService } from '../services/user.service.js';
import { VotingService } from '../services/voting.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { createAuthRouter } from './auth.routes.js';
import { createGroupDineRouter, createPublicDineRouter } from './dine.routes.js';
import { createGroupsRouter } from './groups.routes.js';
import { healthRouter } from './health.routes.js';
import { createInvitationsRouter } from './invitations.routes.js';
import { metaRouter } from './meta.routes.js';
import {
  createGroupOrdersRouter,
  createOrderCatalogRouter,
  createOrdersRouter
} from './order.routes.js';
import { createGroupPayRouter, createPayRouter } from './pay.routes.js';
import { createSquadAiRouter } from './squadai.routes.js';
import { createUsersRouter } from './users.routes.js';
import { createVotingRouter } from './voting.routes.js';

export interface ApiRouterOptions {
  dataStore?: DataStore | null;
  aiProvider?: AiProviderService;
  restaurantProvider?: RestaurantProvider;
  paymentProvider?: PaymentProvider;
}

export function createApiV1Router(options: ApiRouterOptions = {}) {
  const router = Router();

  const getStore = () => resolveDataStore(options.dataStore);
  const requireAuth = createRequireAuth(getStore);

  const aiProvider = options.aiProvider ?? new AiProviderService();
  const authService = new AuthService(getStore);
  const userService = new UserService(getStore);
  const groupService = new GroupService(getStore);
  const squadAiService = new SquadAiService(getStore, aiProvider);
  const votingService = new VotingService(getStore);
  const discoveryService = new RestaurantDiscoveryService(
    getStore,
    options.restaurantProvider
  );
  const orderMenuService = new OrderMenuService(getStore, discoveryService);
  const squadOrderService = new SquadOrderService(
    getStore,
    squadAiService,
    discoveryService,
    orderMenuService,
    aiProvider
  );
  const squadDineService = new SquadDineService(
    getStore,
    squadAiService,
    votingService,
    discoveryService,
    aiProvider,
    (actorUserId, payload) => squadOrderService.createOrder(actorUserId, payload)
  );
  const squadPayService = new SquadPayService(
    getStore,
    options.paymentProvider
  );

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
        invitations: '/invitations',
        dine: '/dine',
        order: '/order',
        orders: '/orders',
        pay: '/pay'
      }
    });
  });

  router.use('/health', healthRouter);
  router.use('/meta', metaRouter);
  router.use('/auth', createAuthRouter(authService, requireAuth));
  router.use('/users', createUsersRouter(userService, requireAuth));
  router.use('/dine', createPublicDineRouter(discoveryService, squadDineService, requireAuth));
  router.use('/order', createOrderCatalogRouter(discoveryService, orderMenuService));
  router.use('/orders', createOrdersRouter(squadOrderService, requireAuth));
  router.use('/pay', createPayRouter(squadPayService, requireAuth));

  const groupsRouter = createGroupsRouter(groupService, requireAuth);
  groupsRouter.use('/:groupId', createSquadAiRouter(squadAiService, requireAuth));
  groupsRouter.use('/:groupId/voting', createVotingRouter(votingService, requireAuth));
  groupsRouter.use('/:groupId/dine', createGroupDineRouter(squadDineService, requireAuth));
  groupsRouter.use('/:groupId/orders', createGroupOrdersRouter(squadOrderService, requireAuth));
  groupsRouter.use('/:groupId/pay', createGroupPayRouter(squadPayService, requireAuth));
  router.use('/groups', groupsRouter);

  router.use('/invitations', createInvitationsRouter(groupService, requireAuth));

  return router;
}

export const apiV1Router = createApiV1Router();
