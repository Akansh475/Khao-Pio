import { Router, type RequestHandler } from 'express';
import { calculateDiningCostEstimate } from '../engine/costEstimation.js';
import type { RestaurantDiscoveryService } from '../services/restaurantDiscovery.service.js';
import type { SquadDineService } from '../services/squadDine.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseWithSchema } from '../validators/common.validators.js';
import {
  createDiningPlanSchema,
  createOrderFromDiningPlanSchema,
  generateDiningShortlistSchema,
  recordDiningHandoffSchema,
  restaurantSearchQuerySchema,
  selectDiningWinnerSchema,
  startDiningVoteSchema,
  updateDiningPlanSchema
} from '../validators/dine.validators.js';
import { uuidSchema } from '../validators/group.validators.js';
import { castVoteSchema } from '../validators/voting.validators.js';

export function createPublicDineRouter(
  discoveryService: RestaurantDiscoveryService,
  squadDineService: SquadDineService,
  requireAuth: RequestHandler
) {
  const router = Router();

  router.get('/restaurants', async (req, res, next) => {
    try {
      const filters = parseWithSchema(restaurantSearchQuerySchema, req.query);
      const result = await discoveryService.search(filters);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/restaurants/:restaurantId', async (req, res, next) => {
    try {
      const restaurantId = req.params.restaurantId?.trim();
      const query = parseWithSchema(restaurantSearchQuerySchema, req.query);
      const result = await discoveryService.getRestaurantById(restaurantId ?? '');
      const costEstimate = calculateDiningCostEstimate(
        result.restaurant,
        query.partySize ?? 4
      );
      sendSuccess(req, res, {
        ...result,
        costEstimate
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/plans', requireAuth, async (req, res, next) => {
    try {
      const plans = await squadDineService.listPlansForUser(req.authUser!.userId);
      sendSuccess(req, res, { plans });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export function createGroupDineRouter(
  squadDineService: SquadDineService,
  requireAuth: RequestHandler
) {
  const router = Router({ mergeParams: true });
  router.use(requireAuth);

  const readGroupId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.groupId);
  const readPlanId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.planId);

  router.get('/plans', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const plans = await squadDineService.listPlansForGroup(groupId, req.authUser!.userId);
      sendSuccess(req, res, { plans });
    } catch (error) {
      next(error);
    }
  });

  router.post('/plans', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const input = parseWithSchema(createDiningPlanSchema, req.body);
      const plan = await squadDineService.createPlan(groupId, req.authUser!.userId, input);
      sendSuccess(req, res, { plan }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.get('/plans/:planId', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const plan = await squadDineService.getPlan(groupId, planId, req.authUser!.userId);
      sendSuccess(req, res, { plan });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/plans/:planId', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const input = parseWithSchema(updateDiningPlanSchema, req.body);
      const plan = await squadDineService.updatePlan(
        groupId,
        planId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { plan });
    } catch (error) {
      next(error);
    }
  });

  router.post('/plans/:planId/shortlist', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const input = parseWithSchema(generateDiningShortlistSchema, req.body ?? {});
      const plan = await squadDineService.generateShortlist(
        groupId,
        planId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { plan });
    } catch (error) {
      next(error);
    }
  });

  router.post('/plans/:planId/voting', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const input = parseWithSchema(startDiningVoteSchema, req.body ?? {});
      const plan = await squadDineService.startVoting(
        groupId,
        planId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { plan }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.post('/plans/:planId/voting/vote', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const input = parseWithSchema(castVoteSchema, req.body);
      const plan = await squadDineService.castVote(
        groupId,
        planId,
        req.authUser!.userId,
        input.optionId
      );
      sendSuccess(req, res, { plan });
    } catch (error) {
      next(error);
    }
  });

  router.post('/plans/:planId/voting/close', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const plan = await squadDineService.closeVoting(
        groupId,
        planId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { plan });
    } catch (error) {
      next(error);
    }
  });

  router.post('/plans/:planId/select-winner', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const input = parseWithSchema(selectDiningWinnerSchema, req.body);
      const plan = await squadDineService.selectWinner(
        groupId,
        planId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { plan });
    } catch (error) {
      next(error);
    }
  });

  router.post('/plans/:planId/handoff', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const input = parseWithSchema(recordDiningHandoffSchema, req.body);
      const plan = await squadDineService.recordHandoff(
        groupId,
        planId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { plan });
    } catch (error) {
      next(error);
    }
  });

  router.post('/plans/:planId/create-order', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const planId = readPlanId(req.params);
      const input = parseWithSchema(createOrderFromDiningPlanSchema, req.body ?? {});
      const result = await squadDineService.createOrderFromPlan(
        groupId,
        planId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, result, result.created ? 201 : 200);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
