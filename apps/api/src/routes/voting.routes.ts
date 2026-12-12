import { Router, type RequestHandler } from 'express';
import type { VotingService } from '../services/voting.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseWithSchema } from '../validators/common.validators.js';
import { uuidSchema } from '../validators/group.validators.js';
import {
  castVoteSchema,
  createVotingSessionSchema
} from '../validators/voting.validators.js';

export function createVotingRouter(
  votingService: VotingService,
  requireAuth: RequestHandler
) {
  const router = Router({ mergeParams: true });

  router.use(requireAuth);

  const readGroupId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.groupId);

  router.get('/', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const sessions = await votingService.listSessions(groupId, req.authUser!.userId);
      sendSuccess(req, res, { sessions });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const input = parseWithSchema(createVotingSessionSchema, req.body);
      const session = await votingService.createSession(
        groupId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { session }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:votingSessionId', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const votingSessionId = parseWithSchema(uuidSchema, req.params.votingSessionId);
      const session = await votingService.getSession(
        groupId,
        votingSessionId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { session });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:votingSessionId/vote', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const votingSessionId = parseWithSchema(uuidSchema, req.params.votingSessionId);
      const input = parseWithSchema(castVoteSchema, req.body);
      const session = await votingService.castVote(
        groupId,
        votingSessionId,
        req.authUser!.userId,
        input.optionId
      );
      sendSuccess(req, res, { session });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:votingSessionId/close', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const votingSessionId = parseWithSchema(uuidSchema, req.params.votingSessionId);
      const session = await votingService.closeSession(
        groupId,
        votingSessionId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { session });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
