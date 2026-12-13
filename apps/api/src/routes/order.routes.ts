import { Router, type RequestHandler } from 'express';
import type { OrderMenuService } from '../services/orderMenu.service.js';
import type { RestaurantDiscoveryService } from '../services/restaurantDiscovery.service.js';
import type { SquadOrderService } from '../services/squadOrder.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseWithSchema } from '../validators/common.validators.js';
import { restaurantSearchQuerySchema } from '../validators/dine.validators.js';
import { uuidSchema } from '../validators/group.validators.js';
import {
  addOrderCartItemSchema,
  createGroupOrderSchema,
  joinGroupOrderSchema,
  menuSearchQuerySchema,
  orderStatusReasonSchema,
  updateGroupOrderSchema,
  updateOrderCartItemSchema
} from '../validators/order.validators.js';

export function createOrderCatalogRouter(
  discoveryService: RestaurantDiscoveryService,
  menuService: OrderMenuService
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

  router.get('/restaurants/:restaurantId/menu', async (req, res, next) => {
    try {
      const restaurantId = req.params.restaurantId?.trim() ?? '';
      const filters = parseWithSchema(menuSearchQuerySchema, req.query);
      const menu = await menuService.getRestaurantMenu(restaurantId, filters);
      sendSuccess(req, res, { menu });
    } catch (error) {
      next(error);
    }
  });

  router.get('/restaurants/:restaurantId/menu/:menuItemId', async (req, res, next) => {
    try {
      const restaurantId = req.params.restaurantId?.trim() ?? '';
      const menuItemId = req.params.menuItemId?.trim() ?? '';
      const result = await menuService.getMenuItem(restaurantId, menuItemId);
      sendSuccess(req, res, { item: result.item, restaurant: result.menu.restaurant });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export function createOrdersRouter(
  orderService: SquadOrderService,
  requireAuth: RequestHandler
) {
  const router = Router();
  router.use(requireAuth);

  const readOrderId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.orderId);

  router.get('/', async (req, res, next) => {
    try {
      const orders = await orderService.listOrdersForUser(req.authUser!.userId);
      sendSuccess(req, res, { orders });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const input = parseWithSchema(createGroupOrderSchema, req.body);
      const order = await orderService.createOrder(req.authUser!.userId, input);
      sendSuccess(req, res, { order }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:orderId', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const order = await orderService.getOrder(orderId, req.authUser!.userId);
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:orderId', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const input = parseWithSchema(updateGroupOrderSchema, req.body);
      const order = await orderService.updateOrder(orderId, req.authUser!.userId, input);
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:orderId/join', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const input = parseWithSchema(joinGroupOrderSchema, req.body ?? {});
      const order = await orderService.joinOrder(
        orderId,
        req.authUser!.userId,
        input.budgetLimit
      );
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:orderId/open', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const { reason } = parseWithSchema(orderStatusReasonSchema, req.body ?? {});
      const order = await orderService.openOrder(orderId, req.authUser!.userId, reason);
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:orderId/lock', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const { reason } = parseWithSchema(orderStatusReasonSchema, req.body ?? {});
      const order = await orderService.lockOrder(orderId, req.authUser!.userId, reason);
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:orderId/place', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const { reason } = parseWithSchema(orderStatusReasonSchema, req.body ?? {});
      const order = await orderService.placeOrder(orderId, req.authUser!.userId, reason);
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:orderId/complete', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const { reason } = parseWithSchema(orderStatusReasonSchema, req.body ?? {});
      const order = await orderService.completeOrder(orderId, req.authUser!.userId, reason);
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:orderId/cancel', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const { reason } = parseWithSchema(orderStatusReasonSchema, req.body ?? {});
      const order = await orderService.cancelOrder(orderId, req.authUser!.userId, reason);
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:orderId/cart', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const order = await orderService.getOrder(orderId, req.authUser!.userId);
      sendSuccess(req, res, {
        orderId: order.id,
        status: order.status,
        orderDeadline: order.orderDeadline,
        participants: order.participants,
        costBreakdown: order.costBreakdown
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:orderId/cart/me', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const data = await orderService.getMyCart(orderId, req.authUser!.userId);
      sendSuccess(req, res, data);
    } catch (error) {
      next(error);
    }
  });

  router.post('/:orderId/cart/items', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const input = parseWithSchema(addOrderCartItemSchema, req.body);
      const order = await orderService.addCartItem(orderId, req.authUser!.userId, input);
      sendSuccess(req, res, { order }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:orderId/cart/items/:cartItemId', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const cartItemId = parseWithSchema(uuidSchema, req.params.cartItemId);
      const input = parseWithSchema(updateOrderCartItemSchema, req.body);
      const order = await orderService.updateCartItem(
        orderId,
        cartItemId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:orderId/cart/items/:cartItemId', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const cartItemId = parseWithSchema(uuidSchema, req.params.cartItemId);
      const order = await orderService.removeCartItem(
        orderId,
        cartItemId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:orderId/cost-breakdown', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const costBreakdown = await orderService.getCostBreakdown(
        orderId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { costBreakdown });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:orderId/history', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const order = await orderService.getOrder(orderId, req.authUser!.userId);
      sendSuccess(req, res, { statusHistory: order.statusHistory });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:orderId/tracking', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const order = await orderService.getOrder(orderId, req.authUser!.userId);
      sendSuccess(req, res, {
        orderId: order.id,
        status: order.status,
        fulfillmentType: order.fulfillmentType,
        trackingEvents: order.trackingEvents
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:orderId/tracking/advance', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const order = await orderService.advanceDemoTracking(
        orderId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { order });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:orderId/recommendations', async (req, res, next) => {
    try {
      const orderId = readOrderId(req.params);
      const recommendations = await orderService.getOrderRecommendations(
        orderId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { recommendations });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export function createGroupOrdersRouter(
  orderService: SquadOrderService,
  requireAuth: RequestHandler
) {
  const router = Router({ mergeParams: true });
  router.use(requireAuth);

  const readGroupId = (params: Record<string, string | undefined>) =>
    parseWithSchema(uuidSchema, params.groupId);

  router.get('/', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const orders = await orderService.listOrdersForGroup(groupId, req.authUser!.userId);
      sendSuccess(req, res, { orders });
    } catch (error) {
      next(error);
    }
  });

  router.get('/recommendations', async (req, res, next) => {
    try {
      const groupId = readGroupId(req.params);
      const recommendations = await orderService.getGroupOrderRestaurantRecommendations(
        groupId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { recommendations });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
