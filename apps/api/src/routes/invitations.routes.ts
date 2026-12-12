import { Router, type RequestHandler } from 'express';
import type { GroupService } from '../services/group.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createInvitationsRouter(
  groupService: GroupService,
  requireAuth: RequestHandler
) {
  const router = Router();

  router.use(requireAuth);

  router.get('/:code', async (req, res, next) => {
    try {
      const invitation = await groupService.previewInvitation(
        String(req.params.code),
        req.authUser!.userId
      );
      sendSuccess(req, res, { invitation });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
