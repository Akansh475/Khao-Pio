import type {
  CreateGroupPayload,
  CreateInvitationPayload,
  GroupDetailDto,
  GroupInvitationDto,
  GroupSummaryDto,
  InvitationPreviewDto,
  UpdateGroupPayload
} from '@squadchoice/shared';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';
import { generateInviteCode, normalizeInviteCode } from '../utils/inviteCode.js';

export class GroupService {
  constructor(private readonly getStore: () => DataStore) {}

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
        'Only the group host can perform this action.',
        403,
        'HOST_PERMISSION_REQUIRED'
      );
    }
    return membership;
  }

  public async createGroup(
    userId: string,
    input: CreateGroupPayload
  ): Promise<GroupDetailDto> {
    const store = this.getStore();
    return store.createGroupWithHostAndInvite({
      hostUserId: userId,
      name: input.name,
      description: input.description ?? '',
      maxBudgetPerPerson: input.maxBudgetPerPerson,
      initialInviteCode: generateInviteCode()
    });
  }

  public async listUserGroups(userId: string): Promise<GroupSummaryDto[]> {
    const store = this.getStore();
    return store.listGroupsForUser(userId);
  }

  public async getGroupDetail(groupId: string, userId: string): Promise<GroupDetailDto> {
    await this.assertMembership(groupId, userId);
    const store = this.getStore();
    const detail = await store.getGroupDetailForUser(groupId, userId);
    if (!detail) {
      throw new AppError('Group not found.', 404, 'GROUP_NOT_FOUND');
    }
    return detail;
  }

  public async updateGroup(
    groupId: string,
    userId: string,
    input: UpdateGroupPayload
  ): Promise<GroupDetailDto> {
    await this.assertHost(groupId, userId);
    const store = this.getStore();
    await store.updateGroup(groupId, input);
    const detail = await store.getGroupDetailForUser(groupId, userId);
    if (!detail) {
      throw new AppError('Group not found.', 404, 'GROUP_NOT_FOUND');
    }
    return detail;
  }

  public async deleteGroup(groupId: string, userId: string): Promise<void> {
    await this.assertHost(groupId, userId);
    const store = this.getStore();
    await store.deleteGroup(groupId);
  }

  public async createInvitation(
    groupId: string,
    userId: string,
    input: CreateInvitationPayload
  ): Promise<GroupInvitationDto> {
    await this.assertHost(groupId, userId);
    const store = this.getStore();

    const expiresAt =
      input.expiresInDays !== undefined && input.expiresInDays !== null
        ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

    return store.createInvitation({
      groupId,
      createdByUserId: userId,
      code: generateInviteCode(),
      maxUses: input.maxUses ?? null,
      expiresAt
    });
  }

  public async revokeInvitation(
    groupId: string,
    invitationId: string,
    userId: string
  ): Promise<GroupInvitationDto> {
    await this.assertHost(groupId, userId);
    const store = this.getStore();
    const revoked = await store.revokeInvitation(groupId, invitationId);
    if (!revoked) {
      throw new AppError('Invitation not found for this group.', 404, 'INVITATION_NOT_FOUND');
    }
    return revoked;
  }

  public async previewInvitation(
    rawCode: string,
    userId: string
  ): Promise<InvitationPreviewDto> {
    const store = this.getStore();
    const code = normalizeInviteCode(rawCode);
    const preview = await store.getInvitationPreview(code, userId);
    if (!preview) {
      throw new AppError('Invitation code not found.', 404, 'INVITATION_NOT_FOUND');
    }
    return preview;
  }

  public async joinGroupByCode(
    rawCode: string,
    userId: string
  ): Promise<GroupDetailDto> {
    const store = this.getStore();
    const code = normalizeInviteCode(rawCode);
    const result = await store.joinGroupByCode(code, userId);
    if (result.alreadyMember) {
      throw new AppError(
        'You are already a member of this group.',
        409,
        'ALREADY_GROUP_MEMBER'
      );
    }

    const detail = await store.getGroupDetailForUser(result.groupId, userId);
    if (!detail) {
      throw new AppError('Failed to load joined group.', 500, 'GROUP_LOAD_FAILED');
    }
    return detail;
  }

  public async removeMember(
    groupId: string,
    actorUserId: string,
    targetUserId: string
  ): Promise<GroupDetailDto> {
    await this.assertHost(groupId, actorUserId);

    if (actorUserId === targetUserId) {
      throw new AppError(
        'The host cannot remove themselves. Disband the group instead.',
        400,
        'CANNOT_REMOVE_HOST'
      );
    }

    const store = this.getStore();
    const targetMembership = await store.getMembership(groupId, targetUserId);
    if (!targetMembership) {
      throw new AppError('Member not found in this group.', 404, 'MEMBER_NOT_FOUND');
    }

    const removed = await store.removeMember(groupId, targetUserId);
    if (!removed) {
      throw new AppError('Unable to remove this member.', 400, 'MEMBER_REMOVE_FAILED');
    }

    const detail = await store.getGroupDetailForUser(groupId, actorUserId);
    if (!detail) {
      throw new AppError('Group not found.', 404, 'GROUP_NOT_FOUND');
    }
    return detail;
  }

  public async leaveGroup(
    groupId: string,
    userId: string
  ): Promise<{ left: boolean; groupDeleted: boolean }> {
    await this.assertMembership(groupId, userId);
    const store = this.getStore();
    return store.leaveGroup(groupId, userId);
  }
}
