import { Router, type RequestHandler } from 'express';
import type { GroupService } from '../services/group.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseWithSchema } from '../validators/common.validators.js';
import {
  createGroupSchema,
  createInvitationSchema,
  joinGroupSchema,
  updateGroupSchema,
  uuidSchema
} from '../validators/group.validators.js';

export function createGroupsRouter(groupService: GroupService, requireAuth: RequestHandler) {
  const router = Router();

  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const groups = await groupService.listUserGroups(req.authUser!.userId);
      sendSuccess(req, res, { groups });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const input = parseWithSchema(createGroupSchema, req.body);
      const group = await groupService.createGroup(req.authUser!.userId, input);
      sendSuccess(req, res, { group }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.post('/join', async (req, res, next) => {
    try {
      const input = parseWithSchema(joinGroupSchema, req.body);
      const group = await groupService.joinGroupByCode(input.code, req.authUser!.userId);
      sendSuccess(req, res, { group });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:groupId', async (req, res, next) => {
    try {
      const groupId = parseWithSchema(uuidSchema, req.params.groupId);
      const group = await groupService.getGroupDetail(groupId, req.authUser!.userId);
      sendSuccess(req, res, { group });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:groupId', async (req, res, next) => {
    try {
      const groupId = parseWithSchema(uuidSchema, req.params.groupId);
      const input = parseWithSchema(updateGroupSchema, req.body);
      const group = await groupService.updateGroup(groupId, req.authUser!.userId, input);
      sendSuccess(req, res, { group });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:groupId', async (req, res, next) => {
    try {
      const groupId = parseWithSchema(uuidSchema, req.params.groupId);
      await groupService.deleteGroup(groupId, req.authUser!.userId);
      sendSuccess(req, res, { deleted: true });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:groupId/leave', async (req, res, next) => {
    try {
      const groupId = parseWithSchema(uuidSchema, req.params.groupId);
      const result = await groupService.leaveGroup(groupId, req.authUser!.userId);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:groupId/members/:memberUserId', async (req, res, next) => {
    try {
      const groupId = parseWithSchema(uuidSchema, req.params.groupId);
      const memberUserId = parseWithSchema(uuidSchema, req.params.memberUserId);
      const group = await groupService.removeMember(
        groupId,
        req.authUser!.userId,
        memberUserId
      );
      sendSuccess(req, res, { group });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:groupId/invitations', async (req, res, next) => {
    try {
      const groupId = parseWithSchema(uuidSchema, req.params.groupId);
      const input = parseWithSchema(createInvitationSchema, req.body ?? {});
      const invitation = await groupService.createInvitation(
        groupId,
        req.authUser!.userId,
        input
      );
      sendSuccess(req, res, { invitation }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:groupId/invitations/:invitationId/revoke', async (req, res, next) => {
    try {
      const groupId = parseWithSchema(uuidSchema, req.params.groupId);
      const invitationId = parseWithSchema(uuidSchema, req.params.invitationId);
      const invitation = await groupService.revokeInvitation(
        groupId,
        invitationId,
        req.authUser!.userId
      );
      sendSuccess(req, res, { invitation });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
