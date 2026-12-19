import type {
  AddOrderCartItemPayload,
  CreateGroupOrderPayload,
  DeliveryTrackingStage,
  GroupOrderDto,
  MenuItemCustomizationDto,
  MenuItemDto,
  OrderAiRecommendationResultDto,
  OrderCostBreakdownDto,
  OrderParticipantSummaryDto,
  UpdateGroupOrderPayload,
  UpdateOrderCartItemPayload
} from '@squadchoice/shared';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';
import { resolveParticipantEffectiveBudgetUsd } from '../engine/orderCost.js';
import { toCents } from '../engine/paymentAllocation.js';
import { findMenuItemConstraintViolations } from '../engine/scoring.js';
import { AiProviderService } from './aiProvider.service.js';
import { OrderMenuService } from './orderMenu.service.js';
import { RestaurantDiscoveryService } from './restaurantDiscovery.service.js';
import { SquadAiService } from './squadai.service.js';

const DEMO_DELIVERY_PROGRESSION: ReadonlyArray<{
  stage: DeliveryTrackingStage;
  title: string;
  description: string;
  markCompleted?: boolean;
}> = [
  {
    stage: 'ORDER_CONFIRMED',
    title: 'Order confirmed (Demo)',
    description: 'Simulated restaurant confirmation received for the consolidated group cart.'
  },
  {
    stage: 'PREPARING',
    title: 'Kitchen preparing items (Demo)',
    description: 'Simulated kitchen prep underway for all member selections.'
  },
  {
    stage: 'PACKED',
    title: 'Packed and labelled per member (Demo)',
    description: 'Simulated order packed with dietary & allergy separation labels.'
  },
  {
    stage: 'DISPATCHED',
    title: 'Dispatched with courier (Demo)',
    description: 'Simulated courier pickup completed (demonstration tracking flow).'
  },
  {
    stage: 'OUT_FOR_DELIVERY',
    title: 'Out for delivery (Demo)',
    description: 'Simulated delivery en route to group drop-off location.'
  },
  {
    stage: 'DELIVERED',
    title: 'Delivered to group (Demo)',
    description: 'Simulated delivery marked complete.',
    markCompleted: true
  }
];

const DEMO_PICKUP_PROGRESSION: ReadonlyArray<{
  stage: DeliveryTrackingStage;
  title: string;
  description: string;
  markCompleted?: boolean;
}> = [
  {
    stage: 'ORDER_CONFIRMED',
    title: 'Order confirmed (Demo)',
    description: 'Simulated pickup order confirmed by venue.'
  },
  {
    stage: 'PREPARING',
    title: 'Kitchen preparing pickup order (Demo)',
    description: 'Simulated kitchen prep underway.'
  },
  {
    stage: 'READY_FOR_PICKUP',
    title: 'Ready for pickup at counter (Demo)',
    description: 'Simulated order is ready at the restaurant pickup station.'
  },
  {
    stage: 'COMPLETED',
    title: 'Picked up by squad (Demo)',
    description: 'Simulated pickup completed.',
    markCompleted: true
  }
];

export class SquadOrderService {
  constructor(
    private readonly getStore: () => DataStore,
    private readonly squadAiService: SquadAiService,
    private readonly discoveryService: RestaurantDiscoveryService,
    private readonly menuService: OrderMenuService,
    private readonly aiProvider: AiProviderService = new AiProviderService()
  ) {}

  private async assertMembership(groupId: string, userId: string) {
    const store = this.getStore();
    const membership = await store.getMembership(groupId, userId);
    if (!membership) {
      throw new AppError(
        'You do not have access to this group.',
        403,
        'GROUP_ACCESS_DENIED'
      );
    }
    return membership;
  }

  private async assertHost(groupId: string, userId: string) {
    const membership = await this.assertMembership(groupId, userId);
    if (membership.role !== 'HOST') {
      throw new AppError(
        'Only the group host can manage group order settings and status transitions.',
        403,
        'HOST_PERMISSION_REQUIRED'
      );
    }
    return membership;
  }

  private async loadAuthorizedOrder(orderId: string, actorUserId: string) {
    const store = this.getStore();
    const order = await store.getGroupOrder(orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }
    const membership = await this.assertMembership(order.groupId, actorUserId);
    return { order, membership };
  }

  private resolveSelectedCustomizations(
    menuItem: MenuItemDto,
    requestedIds: string[]
  ): MenuItemCustomizationDto[] {
    const byId = new Map(menuItem.customizations.map((c) => [c.id, c]));
    const selected: MenuItemCustomizationDto[] = [];
    const countsByGroup = new Map<string, number>();

    for (const id of requestedIds) {
      const cust = byId.get(id);
      if (!cust || !cust.isAvailable) {
        throw new AppError(
          `Customization option "${id}" is not valid or unavailable for ${menuItem.name}.`,
          400,
          'INVALID_CUSTOMIZATION'
        );
      }
      const nextCount = (countsByGroup.get(cust.groupName) ?? 0) + 1;
      if (nextCount > cust.maxSelections) {
        throw new AppError(
          `Too many selections in customization group "${cust.groupName}" (max ${cust.maxSelections}).`,
          400,
          'CUSTOMIZATION_LIMIT_EXCEEDED'
        );
      }
      countsByGroup.set(cust.groupName, nextCount);
      selected.push(cust);
    }

    const requiredGroups = new Set(
      menuItem.customizations
        .filter((cust) => cust.isRequired && cust.isAvailable)
        .map((cust) => cust.groupName)
    );
    for (const groupName of requiredGroups) {
      if ((countsByGroup.get(groupName) ?? 0) === 0) {
        throw new AppError(
          `Required customization group "${groupName}" must have at least one selection.`,
          400,
          'REQUIRED_CUSTOMIZATION_MISSING'
        );
      }
    }

    return selected;
  }

  private async assertMemberCartItemSafety(
    groupId: string,
    targetUserId: string,
    menuItem: MenuItemDto
  ): Promise<void> {
    const store = this.getStore();
    const ctx = await store.getGroupPreferencesContext(groupId);
    const member = ctx?.members.find((m) => m.userId === targetUserId);

    let dietaryStyle = member?.dietaryStyle ?? 'omnivore';
    let allergies = member?.foodAllergies ?? [];
    let strictRestrictions = member?.dietaryRestrictions ?? [];

    if (!member) {
      const user = await store.findUserById(targetUserId);
      if (user) {
        strictRestrictions = user.profile.foodRestrictions ?? [];
      }
    }

    const violations = findMenuItemConstraintViolations({
      item: menuItem,
      dietaryStyle,
      allergies,
      strictRestrictions
    });

    if (violations.length > 0) {
      throw new AppError(
        `Menu item "${menuItem.name}" violates dietary or allergy constraints: ${violations.join(' ')}`,
        400,
        'DIETARY_ALLERGY_VIOLATION'
      );
    }
  }

  private async revalidateOrderParticipantsBeforeFinalize(
    order: GroupOrderDto
  ): Promise<void> {
    const activeParticipants = order.participants.filter((p) => p.items.length > 0);
    if (activeParticipants.length === 0) return;

    const store = this.getStore();
    const [ctx, menu] = await Promise.all([
      store.getGroupPreferencesContext(order.groupId),
      this.menuService.getRestaurantMenu(order.restaurantId)
    ]);

    const menuItemsById = new Map<string, MenuItemDto>(
      menu.categories.flatMap((category) => category.items.map((item) => [item.id, item]))
    );
    const memberByUserId = new Map(
      (ctx?.members ?? []).map((member) => [member.userId, member])
    );

    for (const participant of activeParticipants) {
      const member = memberByUserId.get(participant.userId);
      const user = member ? null : await store.findUserById(participant.userId);
      const effectiveBudget = resolveParticipantEffectiveBudgetUsd({
        orderMaxIndividualBudget: resolveParticipantEffectiveBudgetUsd({
          orderMaxIndividualBudget: order.maxIndividualBudget,
          participantBudgetLimit: participant.budgetLimit,
          profileFoodBudget: user?.profile.foodBudget ?? null
        }),
        participantBudgetLimit: member?.maxIndividualBudget ?? null,
        profileFoodBudget: null
      });

      if (
        effectiveBudget !== null &&
        toCents(participant.individualSubtotal) > toCents(effectiveBudget)
      ) {
        throw new AppError(
          `${participant.fullName} exceeds their individual budget limit ($${effectiveBudget.toFixed(2)} limit vs $${participant.individualSubtotal.toFixed(2)} selected).`,
          400,
          'BUDGET_EXCEEDED'
        );
      }

      if (!member) continue;
      for (const cartItem of participant.items) {
        const menuItem = menuItemsById.get(cartItem.menuItemId);
        if (!menuItem) continue;
        const violations = findMenuItemConstraintViolations({
          item: menuItem,
          dietaryStyle: member.dietaryStyle,
          allergies: member.foodAllergies,
          strictRestrictions: member.dietaryRestrictions
        });
        if (violations.length > 0) {
          throw new AppError(
            `${participant.fullName}'s selected item "${cartItem.itemName}" violates dietary or allergy constraints: ${violations.join(' ')}`,
            400,
            'DIETARY_ALLERGY_VIOLATION'
          );
        }
      }
    }
  }

  public async listOrdersForUser(userId: string): Promise<GroupOrderDto[]> {
    const store = this.getStore();
    return store.listGroupOrdersForUser(userId);
  }

  public async listOrdersForGroup(
    groupId: string,
    actorUserId: string
  ): Promise<GroupOrderDto[]> {
    await this.assertMembership(groupId, actorUserId);
    const store = this.getStore();
    return store.listGroupOrdersForGroup(groupId);
  }

  public async getOrder(orderId: string, actorUserId: string): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    return order;
  }

  public async createOrder(
    actorUserId: string,
    input: CreateGroupOrderPayload
  ): Promise<GroupOrderDto> {
    await this.assertHost(input.groupId, actorUserId);

    const deadlineMs = Date.parse(input.orderDeadline);
    if (Number.isNaN(deadlineMs) || deadlineMs <= Date.now()) {
      throw new AppError(
        'Ordering deadline must be in the future.',
        400,
        'INVALID_ORDER_DEADLINE'
      );
    }

    const fulfillmentType = input.fulfillmentType ?? 'DELIVERY';
    if (fulfillmentType === 'DELIVERY' && (!input.deliveryAddress || input.deliveryAddress.trim().length < 3)) {
      throw new AppError(
        'Delivery address is required for delivery group orders.',
        400,
        'DELIVERY_ADDRESS_REQUIRED'
      );
    }

    const { restaurant } = await this.discoveryService.getRestaurantById(input.restaurantId);
    const menu = await this.menuService.getRestaurantMenu(restaurant.id);
    if (menu.categories.length === 0) {
      throw new AppError(
        'Selected restaurant has no menu items available for group ordering.',
        400,
        'RESTAURANT_MENU_UNAVAILABLE'
      );
    }

    const store = this.getStore();
    return store.createGroupOrder({
      groupId: input.groupId,
      createdByUserId: actorUserId,
      restaurantId: restaurant.id,
      restaurant,
      title: input.title,
      orderDeadline: new Date(deadlineMs).toISOString(),
      fulfillmentType,
      deliveryAddress: input.deliveryAddress?.trim() ?? '',
      maxIndividualBudget: input.maxIndividualBudget ?? null,
      instructions: input.instructions?.trim() ?? '',
      openImmediately: input.openImmediately ?? true,
      diningPlanId: input.diningPlanId ?? null
    });
  }

  public async updateOrder(
    orderId: string,
    actorUserId: string,
    input: UpdateGroupOrderPayload
  ): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    await this.assertHost(order.groupId, actorUserId);

    if (input.orderDeadline !== undefined) {
      const deadlineMs = Date.parse(input.orderDeadline);
      if (Number.isNaN(deadlineMs) || deadlineMs <= Date.now()) {
        throw new AppError(
          'Updated ordering deadline must be in the future.',
          400,
          'INVALID_ORDER_DEADLINE'
        );
      }
    }

    const nextFulfillmentType = input.fulfillmentType ?? order.fulfillmentType;
    const nextDeliveryAddress =
      input.deliveryAddress !== undefined
        ? input.deliveryAddress.trim()
        : order.deliveryAddress.trim();
    if (nextFulfillmentType === 'DELIVERY' && nextDeliveryAddress.length < 3) {
      throw new AppError(
        'A valid delivery address is required for delivery orders.',
        400,
        'DELIVERY_ADDRESS_REQUIRED'
      );
    }

    const store = this.getStore();
    const updated = await store.updateGroupOrder(orderId, {
      ...input,
      deliveryAddress:
        input.deliveryAddress !== undefined ? nextDeliveryAddress : undefined,
      instructions:
        input.instructions !== undefined ? input.instructions.trim() : undefined,
      orderDeadline: input.orderDeadline
        ? new Date(Date.parse(input.orderDeadline)).toISOString()
        : undefined
    });
    if (!updated) throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    return updated;
  }

  public async joinOrder(
    orderId: string,
    actorUserId: string,
    budgetLimit: number | null
  ): Promise<GroupOrderDto> {
    await this.loadAuthorizedOrder(orderId, actorUserId);
    const store = this.getStore();
    return store.joinGroupOrder(orderId, actorUserId, budgetLimit);
  }

  public async openOrder(
    orderId: string,
    actorUserId: string,
    reason = ''
  ): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    await this.assertHost(order.groupId, actorUserId);
    const store = this.getStore();
    return store.transitionGroupOrderStatus({
      orderId,
      toStatus: 'OPEN',
      actorUserId,
      reason: reason || 'Host opened ordering'
    });
  }

  public async lockOrder(
    orderId: string,
    actorUserId: string,
    reason = ''
  ): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    await this.assertHost(order.groupId, actorUserId);
    const store = this.getStore();
    return store.transitionGroupOrderStatus({
      orderId,
      toStatus: 'LOCKED',
      actorUserId,
      reason: reason || 'Host locked order selections',
      validateBeforeCommit: async () => {
        const latestOrder = await store.getGroupOrder(orderId);
        if (latestOrder) {
          await this.revalidateOrderParticipantsBeforeFinalize(latestOrder);
        }
      }
    });
  }

  public async placeOrder(
    orderId: string,
    actorUserId: string,
    reason = ''
  ): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    await this.assertHost(order.groupId, actorUserId);
    const store = this.getStore();
    return store.transitionGroupOrderStatus({
      orderId,
      toStatus: 'PLACED',
      actorUserId,
      reason: reason || 'Host placed consolidated group order',
      validateBeforeCommit: async () => {
        const latestOrder = await store.getGroupOrder(orderId);
        if (latestOrder) {
          await this.revalidateOrderParticipantsBeforeFinalize(latestOrder);
        }
      },
      initialTrackingEvent: {
        stage: 'ORDER_CONFIRMED',
        title: 'Order confirmed (Demo)',
        description:
          'Simulated order placement logged. No external restaurant dispatch or payment settlement occurred.',
        isDemoTracking: true,
        providerTrackingRef: null
      }
    });
  }

  public async completeOrder(
    orderId: string,
    actorUserId: string,
    reason = ''
  ): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    await this.assertHost(order.groupId, actorUserId);
    const store = this.getStore();
    return store.transitionGroupOrderStatus({
      orderId,
      toStatus: 'COMPLETED',
      actorUserId,
      reason: reason || 'Order marked completed'
    });
  }

  public async cancelOrder(
    orderId: string,
    actorUserId: string,
    reason = ''
  ): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    await this.assertHost(order.groupId, actorUserId);
    const store = this.getStore();
    return store.transitionGroupOrderStatus({
      orderId,
      toStatus: 'CANCELLED',
      actorUserId,
      reason: reason || 'Host cancelled group order'
    });
  }

  public async addCartItem(
    orderId: string,
    actorUserId: string,
    input: AddOrderCartItemPayload
  ): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    const { item: menuItem } = await this.menuService.getMenuItem(
      order.restaurantId,
      input.menuItemId
    );
    if (!menuItem.isAvailable) {
      throw new AppError(
        `Menu item "${menuItem.name}" is currently unavailable.`,
        400,
        'MENU_ITEM_UNAVAILABLE'
      );
    }
    await this.assertMemberCartItemSafety(order.groupId, actorUserId, menuItem);
    const customizations = this.resolveSelectedCustomizations(
      menuItem,
      input.customizationIds ?? []
    );

    const store = this.getStore();
    return store.addOrderCartItem({
      orderId,
      userId: actorUserId,
      menuItem,
      customizations,
      quantity: input.quantity,
      specialInstructions: input.specialInstructions?.trim() ?? ''
    });
  }

  public async updateCartItem(
    orderId: string,
    cartItemId: string,
    actorUserId: string,
    input: UpdateOrderCartItemPayload
  ): Promise<GroupOrderDto> {
    const { order, membership } = await this.loadAuthorizedOrder(orderId, actorUserId);
    const isHost = membership.role === 'HOST';

    const ownerParticipant = order.participants.find((p) =>
      p.items.some((i) => i.id === cartItemId)
    );
    const existingItem = ownerParticipant?.items.find((i) => i.id === cartItemId);
    if (!existingItem) {
      throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
    }

    const isQuantityIncrease =
      input.quantity !== undefined && input.quantity > existingItem.quantity;

    let customizations: MenuItemCustomizationDto[] | undefined;
    if (input.customizationIds !== undefined || isQuantityIncrease) {
      const { item: menuItem } = await this.menuService.getMenuItem(
        order.restaurantId,
        existingItem.menuItemId
      );
      if (!menuItem.isAvailable) {
        throw new AppError(
          `Menu item "${menuItem.name}" is currently unavailable.`,
          400,
          'MENU_ITEM_UNAVAILABLE'
        );
      }
      await this.assertMemberCartItemSafety(
        order.groupId,
        ownerParticipant?.userId ?? actorUserId,
        menuItem
      );
      if (input.customizationIds !== undefined) {
        customizations = this.resolveSelectedCustomizations(
          menuItem,
          input.customizationIds
        );
      }
    }

    const store = this.getStore();
    return store.updateOrderCartItem({
      orderId,
      cartItemId,
      actorUserId,
      isHost,
      quantity: input.quantity,
      customizations,
      specialInstructions: input.specialInstructions?.trim()
    });
  }

  public async removeCartItem(
    orderId: string,
    cartItemId: string,
    actorUserId: string
  ): Promise<GroupOrderDto> {
    const { membership } = await this.loadAuthorizedOrder(orderId, actorUserId);
    const store = this.getStore();
    return store.removeOrderCartItem({
      orderId,
      cartItemId,
      actorUserId,
      isHost: membership.role === 'HOST'
    });
  }

  public async getMyCart(
    orderId: string,
    actorUserId: string
  ): Promise<{ order: GroupOrderDto; participant: OrderParticipantSummaryDto | null }> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    const participant = order.participants.find((p) => p.userId === actorUserId) ?? null;
    return { order, participant };
  }

  public async getCostBreakdown(
    orderId: string,
    actorUserId: string
  ): Promise<OrderCostBreakdownDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    return order.costBreakdown;
  }

  public async advanceDemoTracking(
    orderId: string,
    actorUserId: string
  ): Promise<GroupOrderDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    await this.assertHost(order.groupId, actorUserId);

    if (order.status !== 'PLACED') {
      throw new AppError(
        order.status === 'COMPLETED'
          ? 'Delivery tracking has already completed.'
          : 'Place the locked order before advancing delivery tracking.',
        409,
        'ORDER_NOT_PLACED'
      );
    }

    const progression =
      order.fulfillmentType === 'PICKUP'
        ? DEMO_PICKUP_PROGRESSION
        : DEMO_DELIVERY_PROGRESSION;

    const existingStages = new Set(order.trackingEvents.map((e) => e.stage));
    const nextStep = progression.find((step) => !existingStages.has(step.stage));

    if (!nextStep) {
      throw new AppError(
        'All demonstration tracking stages have already been recorded.',
        409,
        'TRACKING_ALREADY_COMPLETE'
      );
    }

    const store = this.getStore();
    return store.addDeliveryTrackingEvent({
      orderId,
      stage: nextStep.stage,
      title: nextStep.title,
      description: nextStep.description,
      isDemoTracking: true,
      providerTrackingRef: null,
      markOrderCompleted: Boolean(nextStep.markCompleted),
      actorUserId
    });
  }

  public async getOrderRecommendations(
    orderId: string,
    actorUserId: string
  ): Promise<OrderAiRecommendationResultDto> {
    const { order } = await this.loadAuthorizedOrder(orderId, actorUserId);
    const summary = await this.squadAiService.getGroupPreferencesSummary(
      order.groupId,
      actorUserId
    );
    const [discovery, menu] = await Promise.all([
      this.discoveryService.search({}),
      this.menuService.getRestaurantMenu(order.restaurantId)
    ]);

    return this.aiProvider.generateOrderRecommendations({
      restaurants: discovery.restaurants,
      menuCategories: menu.categories,
      summary,
      memberUserId: actorUserId,
      maxIndividualBudget: order.maxIndividualBudget
    });
  }

  public async getGroupOrderRestaurantRecommendations(
    groupId: string,
    actorUserId: string
  ): Promise<OrderAiRecommendationResultDto> {
    const summary = await this.squadAiService.getGroupPreferencesSummary(groupId, actorUserId);
    const discovery = await this.discoveryService.search({});
    return this.aiProvider.generateOrderRecommendations({
      restaurants: discovery.restaurants,
      menuCategories: [],
      summary,
      memberUserId: actorUserId,
      maxIndividualBudget: summary.hardConstraints.effectiveMaxBudgetPerPerson
    });
  }
}
