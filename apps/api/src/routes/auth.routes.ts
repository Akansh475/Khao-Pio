import { Router, type RequestHandler } from 'express';
import type { AuthService } from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { clearSessionCookie, setSessionCookie } from '../utils/jwt.js';
import { loginSchema, registerSchema } from '../validators/auth.validators.js';
import { parseWithSchema } from '../validators/common.validators.js';

export function createAuthRouter(authService: AuthService, requireAuth: RequestHandler) {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const input = parseWithSchema(registerSchema, req.body);
      const { user, token } = await authService.register(input);
      setSessionCookie(res, token);
      sendSuccess(req, res, { user }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const input = parseWithSchema(loginSchema, req.body);
      const { user, token } = await authService.login(input);
      setSessionCookie(res, token);
      sendSuccess(req, res, { user });
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', (req, res) => {
    clearSessionCookie(res);
    sendSuccess(req, res, { loggedOut: true });
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await authService.getCurrentUser(req.authUser!.userId);
      sendSuccess(req, res, { user });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
