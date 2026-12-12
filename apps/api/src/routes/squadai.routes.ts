import { Router, type RequestHandler } from 'express';
import type { SquadAiService } from '../services/squadai.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseWithSchema } from '../validators/common.validators.js';
import { uuidSchema } from '../validators/group.validators.js';
import {
  generateRecommendationsSchema,
  updateMemberPreferenceSchema
} from '../validators/squadai.validators.js';

export function createSquadAiRouter(
  squadAiService: SquadAiService,
  requireAuth: RequestHandler
) {
  const router = Router({ mergeParams: true });

  router.use(requireAuth);

  const readGroupId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.groupId);

  router.get('/preferences', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const summary = await squadAiService.getGroupPreferencesSummary(
        groupId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { summary });
    } catch (error) {
      next(error);
    }
  });

  router.put('/preferences/me', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const input = parseWithSchema(updateMemberPreferenceSchema, req.body);
      const result = await squadAiService.updateMemberPreference(
        groupId,
        req.authUser!.userId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  });

  router.put('/preferences/:memberUserId', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const memberUserId = parseWithSchema(uuidSchema, req.params.memberUserId);
      const input = parseWithSchema(updateMemberPreferenceSchema, req.body);
      const result = await squadAiService.updateMemberPreference(
        groupId,
        req.authUser!.userId,
        memberUserId,
        input
      );
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/recommendations', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const sessions = await squadAiService.listRecommendationSessions(
        groupId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { sessions });
    } catch (error) {
      next(error);
    }
  });

  router.post('/recommendations', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const input = parseWithSchema(generateRecommendationsSchema, req.body ?? {});
      const session = await squadAiService.generateRecommendations(
        groupId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { session }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.get('/recommendations/:sessionId', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const sessionId = parseWithSchema(uuidSchema, req.params.sessionId);
      const session = await squadAiService.getRecommendationSession(
        groupId,
        sessionId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { session });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
