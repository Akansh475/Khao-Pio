import { Router, type RequestHandler } from 'express';
import { DEMO_PAYMENT_NOTICE } from '@squadchoice/shared';
import type { SquadPayService } from '../services/squadPay.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseWithSchema } from '../validators/common.validators.js';
import { uuidSchema } from '../validators/group.validators.js';
import {
  cancelPaymentSessionSchema,
  createPaymentReminderSchema,
  createPaymentRefundSchema,
  createPaymentSessionSchema,
  selectPaymentStrategySchema,
  simulateCheckoutSchema
} from '../validators/pay.validators.js';

export function createPayRouter(
  payService: SquadPayService,
  requireAuth: RequestHandler
) {
  const router = Router();
  router.use(requireAuth);

  const readSessionId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.sessionId);

  const readOrderId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.orderId);

  router.get('/sessions', async (req, res, next) => {
    try {
      const sessions = await payService.listSessionsForUser(req.authUser!.userId);
      sendSuccess(req, res, { sessions, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions', async (req, res, next) => {
    try {
      const input = parseWithSchema(createPaymentSessionSchema, req.body);
      const session = await payService.createSession(req.authUser!.userId, input);
      sendSuccess(req, res, { session, demoNotice: DEMO_PAYMENT_NOTICE }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.get('/orders/:orderId', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const result = await payService.getSessionByOrderId(orderId, req.authUser!.userId);
      sendSuccess(req, res, { ...result, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  router.get('/sessions/:sessionId', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const session = await payService.getSession(sessionId, req.authUser!.userId);
      sendSuccess(req, res, { session, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  router.get('/sessions/:sessionId/allocations', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const result = await payService.getAllocations(sessionId, req.authUser!.userId);
      sendSuccess(req, res, { ...result, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions/:sessionId/strategy', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const input = parseWithSchema(selectPaymentStrategySchema, req.body);
      const session = await payService.selectStrategy(
        sessionId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { session, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions/:sessionId/checkout', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const input = parseWithSchema(simulateCheckoutSchema, req.body);
      const result = await payService.simulateCheckout(
        sessionId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { ...result, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions/:sessionId/cancel', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const input = parseWithSchema(cancelPaymentSessionSchema, req.body ?? {});
      const session = await payService.cancelSession(
        sessionId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { session, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  router.get('/sessions/:sessionId/refunds', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const session = await payService.getSession(sessionId, req.authUser!.userId);
      sendSuccess(req, res, {
        refunds: session.refunds,
        reconciliation: session.reconciliation,
        demoNotice: DEMO_PAYMENT_NOTICE
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions/:sessionId/refunds', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const input = parseWithSchema(createPaymentRefundSchema, req.body);
      const session = await payService.refundAllocation(
        sessionId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { session, demoNotice: DEMO_PAYMENT_NOTICE }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.get('/sessions/:sessionId/reminders', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const result = await payService.listReminders(sessionId, req.authUser!.userId);
      sendSuccess(req, res, { ...result, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions/:sessionId/reminders', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const input = parseWithSchema(createPaymentReminderSchema, req.body);
      const reminder = await payService.createReminder(
        sessionId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { reminder, demoNotice: DEMO_PAYMENT_NOTICE }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.get('/sessions/:sessionId/ledger', async (req, res, next) => {
    try {
      const sessionId = readSessionId(req.params);
      const result = await payService.getLedger(sessionId, req.authUser!.userId);
      sendSuccess(req, res, { ...result, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export function createGroupPayRouter(
  payService: SquadPayService,
  requireAuth: RequestHandler
) {
  const router = Router({ mergeParams: true });
  router.use(requireAuth);

  const readGroupId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.groupId);

  router.get('/sessions', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const sessions = await payService.listSessionsForGroup(
        groupId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { sessions, demoNotice: DEMO_PAYMENT_NOTICE });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
