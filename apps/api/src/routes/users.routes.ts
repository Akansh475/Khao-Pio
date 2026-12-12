import { Router, type RequestHandler } from 'express';
import type { UserService } from '../services/user.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseWithSchema } from '../validators/common.validators.js';
import { updateProfileSchema } from '../validators/user.validators.js';

export function createUsersRouter(userService: UserService, requireAuth: RequestHandler) {
  const router = Router();

  router.use(requireAuth);

  router.get('/me', async (req, res, next) => {
    try {
      const user = await userService.getProfile(req.authUser!.userId);
      sendSuccess(req, res, { user });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/me', async (req, res, next) => {
    try {
      const input = parseWithSchema(updateProfileSchema, req.body);
      const user = await userService.updateProfile(req.authUser!.userId, input);
      sendSuccess(req, res, { user });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
