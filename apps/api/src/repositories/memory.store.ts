import crypto from 'node:crypto';
import type {
  AuthUserDto,
  GroupDetailDto,
  GroupInvitationDto,
  GroupMemberDto,
  GroupRole,
  GroupSummaryDto,
  InvitationPreviewDto
} from '@squadchoice/shared';
import { AppError } from '../utils/apiResponse.js';
import type {
  CreateGroupInput,
  CreateInvitationInput,
  CreateUserInput,
  DataStore,
  MembershipRecord,
  StoredUserWithHash,
  UpdateGroupInput,
  UpdateProfileInput
} from './types.js';

interface MemoryGroup {
  id: string;
  name: string;
  description: string;
  maxBudgetPerPerson: number;
  hostUserId: string;
  createdAt: string;
  updatedAt: string;
}

interface MemoryInvitation {
  id: string;
  groupId: string;
  code: string;
  createdByUserId: string;
  isActive: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usesCount: number;
  createdAt: string;
}

/**
 * In-memory DataStore intended exclusively for automated Vitest integration tests.
 * Never used in production or development runtime when DATABASE_URL is missing.
 */
export class InMemoryTestStore implements DataStore {
  private readonly users = new Map<string, StoredUserWithHash>();
  private readonly groups = new Map<string, MemoryGroup>();
  private readonly memberships = new Map<string, MembershipRecord>();
  private readonly invitations = new Map<string, MemoryInvitation>();

  private membershipKey(groupId: string, userId: string): string {
    return `${groupId}:${userId}`;
  }

  private toAuthUser(record: StoredUserWithHash): AuthUserDto {
    return {
      id: record.id,
      email: record.email,
      createdAt: record.createdAt,
      profile: {
        ...record.profile,
        dietaryPreferences: [...record.profile.dietaryPreferences],
        favouriteCuisines: [...record.profile.favouriteCuisines],
        foodRestrictions: [...record.profile.foodRestrictions]
      }
    };
  }

  public async findUserByEmail(email: string): Promise<StoredUserWithHash | null> {
    const lower = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email.toLowerCase() === lower) {
        return user;
      }
    }
    return null;
  }

  public async findUserById(userId: string): Promise<AuthUserDto | null> {
    const user = this.users.get(userId);
    return user ? this.toAuthUser(user) : null;
  }

  public async createUserWithProfile(input: CreateUserInput): Promise<AuthUserDto> {
    const existing = await this.findUserByEmail(input.email);
    if (existing) {
      throw new AppError(
        'An account with this email address already exists.',
        409,
        'EMAIL_ALREADY_EXISTS'
      );
    }

    const now = new Date().toISOString();
    const user: StoredUserWithHash = {
      id: crypto.randomUUID(),
      email: input.email,
      passwordHash: input.passwordHash,
      createdAt: now,
      profile: {
        fullName: input.fullName,
        avatarUrl: input.avatarUrl,
        foodBudget: input.foodBudget,
        dietaryPreferences: [...input.dietaryPreferences],
        favouriteCuisines: [...input.favouriteCuisines],
        foodRestrictions: [...input.foodRestrictions],
        updatedAt: now
      }
    };

    this.users.set(user.id, user);
    return this.toAuthUser(user);
  }

  public async updateUserProfile(
    userId: string,
    input: UpdateProfileInput
  ): Promise<AuthUserDto | null> {
    const user = this.users.get(userId);
    if (!user) return null;

    user.profile = {
      fullName: input.fullName,
      avatarUrl: input.avatarUrl,
      foodBudget: input.foodBudget,
      dietaryPreferences: [...input.dietaryPreferences],
      favouriteCuisines: [...input.favouriteCuisines],
      foodRestrictions: [...input.foodRestrictions],
      updatedAt: new Date().toISOString()
    };
    return this.toAuthUser(user);
  }

  public async createGroupWithHostAndInvite(input: CreateGroupInput): Promise<GroupDetailDto> {
    const now = new Date().toISOString();
    const groupId = crypto.randomUUID();
    const group: MemoryGroup = {
      id: groupId,
      name: input.name,
      description: input.description,
      maxBudgetPerPerson: input.maxBudgetPerPerson,
      hostUserId: input.hostUserId,
      createdAt: now,
      updatedAt: now
    };
    this.groups.set(groupId, group);

    this.memberships.set(this.membershipKey(groupId, input.hostUserId), {
      groupId,
      userId: input.hostUserId,
      role: 'HOST',
      joinedAt: now
    });

    const invId = crypto.randomUUID();
    this.invitations.set(invId, {
      id: invId,
      groupId,
      code: input.initialInviteCode,
      createdByUserId: input.hostUserId,
      isActive: true,
      expiresAt: null,
      maxUses: null,
      usesCount: 0,
      createdAt: now
    });

    const detail = await this.getGroupDetailForUser(groupId, input.hostUserId);
    if (!detail) {
      throw new AppError('Failed to load group.', 500, 'GROUP_LOAD_FAILED');
    }
    return detail;
  }

  public async listGroupsForUser(userId: string): Promise<GroupSummaryDto[]> {
    const results: GroupSummaryDto[] = [];
    for (const membership of this.memberships.values()) {
      if (membership.userId !== userId) continue;
      const group = this.groups.get(membership.groupId);
      if (!group) continue;
      const host = this.users.get(group.hostUserId);
      if (!host) continue;

      const memberCount = Array.from(this.memberships.values()).filter(
        (m) => m.groupId === group.id
      ).length;

      const activeInvite = Array.from(this.invitations.values())
        .filter((inv) => inv.groupId === group.id && this.isInviteUsable(inv))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

      results.push({
        id: group.id,
        name: group.name,
        description: group.description,
        maxBudgetPerPerson: group.maxBudgetPerPerson,
        role: membership.role,
        memberCount,
        host: {
          userId: host.id,
          fullName: host.profile.fullName,
          avatarUrl: host.profile.avatarUrl
        },
        activeInvitationCode: activeInvite?.code ?? null,
        createdAt: group.createdAt,
        updatedAt: group.updatedAt
      });
    }
    return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public async getGroupDetailForUser(
    groupId: string,
    userId: string
  ): Promise<GroupDetailDto | null> {
    const group = this.groups.get(groupId);
    if (!group) return null;

    const myMembership = this.memberships.get(this.membershipKey(groupId, userId));
    if (!myMembership) return null;

    const host = this.users.get(group.hostUserId);
    if (!host) return null;

    const members: GroupMemberDto[] = Array.from(this.memberships.values())
      .filter((m) => m.groupId === groupId)
      .map((m) => {
        const user = this.users.get(m.userId)!;
        return {
          userId: m.userId,
          role: m.role,
          joinedAt: m.joinedAt,
          profile: {
            ...user.profile,
            dietaryPreferences: [...user.profile.dietaryPreferences],
            favouriteCuisines: [...user.profile.favouriteCuisines],
            foodRestrictions: [...user.profile.foodRestrictions]
          }
        };
      })
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'HOST' ? -1 : 1;
        return a.joinedAt.localeCompare(b.joinedAt);
      });

    const invitations: GroupInvitationDto[] = Array.from(this.invitations.values())
      .filter((inv) => inv.groupId === groupId)
      .map((inv) => ({
        id: inv.id,
        groupId: inv.groupId,
        code: inv.code,
        isActive: inv.isActive,
        usesCount: inv.usesCount,
        maxUses: inv.maxUses,
        expiresAt: inv.expiresAt,
        createdAt: inv.createdAt
      }))
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      maxBudgetPerPerson: group.maxBudgetPerPerson,
      currentUserRole: myMembership.role,
      host: {
        userId: host.id,
        fullName: host.profile.fullName,
        avatarUrl: host.profile.avatarUrl
      },
      memberCount: members.length,
      members,
      invitations,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt
    };
  }

  public async getMembership(groupId: string, userId: string): Promise<MembershipRecord | null> {
    return this.memberships.get(this.membershipKey(groupId, userId)) ?? null;
  }

  public async updateGroup(groupId: string, input: UpdateGroupInput): Promise<void> {
    const group = this.groups.get(groupId);
    if (!group) return;
    if (input.name !== undefined) group.name = input.name;
    if (input.description !== undefined) group.description = input.description;
    if (input.maxBudgetPerPerson !== undefined) {
      group.maxBudgetPerPerson = input.maxBudgetPerPerson;
    }
    group.updatedAt = new Date().toISOString();
  }

  public async deleteGroup(groupId: string): Promise<void> {
    this.groups.delete(groupId);
    for (const [key, membership] of this.memberships.entries()) {
      if (membership.groupId === groupId) this.memberships.delete(key);
    }
    for (const [id, inv] of this.invitations.entries()) {
      if (inv.groupId === groupId) this.invitations.delete(id);
    }
  }

  public async createInvitation(input: CreateInvitationInput): Promise<GroupInvitationDto> {
    const inv: MemoryInvitation = {
      id: crypto.randomUUID(),
      groupId: input.groupId,
      code: input.code,
      createdByUserId: input.createdByUserId,
      isActive: true,
      expiresAt: input.expiresAt,
      maxUses: input.maxUses,
      usesCount: 0,
      createdAt: new Date().toISOString()
    };
    this.invitations.set(inv.id, inv);
    return {
      id: inv.id,
      groupId: inv.groupId,
      code: inv.code,
      isActive: inv.isActive,
      usesCount: inv.usesCount,
      maxUses: inv.maxUses,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt
    };
  }

  public async revokeInvitation(
    groupId: string,
    invitationId: string
  ): Promise<GroupInvitationDto | null> {
    const inv = this.invitations.get(invitationId);
    if (!inv || inv.groupId !== groupId) return null;
    inv.isActive = false;
    return {
      id: inv.id,
      groupId: inv.groupId,
      code: inv.code,
      isActive: inv.isActive,
      usesCount: inv.usesCount,
      maxUses: inv.maxUses,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt
    };
  }

  private isInviteUsable(inv: MemoryInvitation): boolean {
    if (!inv.isActive) return false;
    if (inv.expiresAt && new Date(inv.expiresAt).getTime() <= Date.now()) return false;
    if (inv.maxUses !== null && inv.usesCount >= inv.maxUses) return false;
    return true;
  }

  private findInviteByCode(code: string): MemoryInvitation | undefined {
    for (const inv of this.invitations.values()) {
      if (inv.code === code) return inv;
    }
    return undefined;
  }

  private assertInviteUsable(inv: MemoryInvitation | undefined): MemoryInvitation {
    if (!inv) {
      throw new AppError('Invitation code not found.', 404, 'INVITATION_NOT_FOUND');
    }
    if (!inv.isActive) {
      throw new AppError('This invitation code has been revoked.', 410, 'INVITATION_REVOKED');
    }
    if (inv.expiresAt && new Date(inv.expiresAt).getTime() <= Date.now()) {
      throw new AppError('This invitation code has expired.', 410, 'INVITATION_EXPIRED');
    }
    if (inv.maxUses !== null && inv.usesCount >= inv.maxUses) {
      throw new AppError(
        'This invitation code has reached its maximum number of uses.',
        410,
        'INVITATION_EXHAUSTED'
      );
    }
    return inv;
  }

  public async getInvitationPreview(
    code: string,
    userId: string
  ): Promise<InvitationPreviewDto | null> {
    const inv = this.findInviteByCode(code);
    if (!inv) return null;
    this.assertInviteUsable(inv);

    const group = this.groups.get(inv.groupId);
    if (!group) return null;
    const host = this.users.get(group.hostUserId);
    const memberCount = Array.from(this.memberships.values()).filter(
      (m) => m.groupId === group.id
    ).length;

    return {
      code: inv.code,
      groupId: group.id,
      groupName: group.name,
      groupDescription: group.description,
      maxBudgetPerPerson: group.maxBudgetPerPerson,
      memberCount,
      hostName: host?.profile.fullName ?? 'Host',
      alreadyMember: this.memberships.has(this.membershipKey(group.id, userId))
    };
  }

  public async joinGroupByCode(
    code: string,
    userId: string
  ): Promise<{ groupId: string; alreadyMember: boolean }> {
    const inv = this.assertInviteUsable(this.findInviteByCode(code));
    const key = this.membershipKey(inv.groupId, userId);

    if (this.memberships.has(key)) {
      return { groupId: inv.groupId, alreadyMember: true };
    }

    this.memberships.set(key, {
      groupId: inv.groupId,
      userId,
      role: 'MEMBER' as GroupRole,
      joinedAt: new Date().toISOString()
    });
    inv.usesCount += 1;

    const group = this.groups.get(inv.groupId);
    if (group) group.updatedAt = new Date().toISOString();

    return { groupId: inv.groupId, alreadyMember: false };
  }

  public async removeMember(groupId: string, targetUserId: string): Promise<boolean> {
    const key = this.membershipKey(groupId, targetUserId);
    const membership = this.memberships.get(key);
    if (!membership || membership.role !== 'MEMBER') return false;
    this.memberships.delete(key);
    return true;
  }

  public async leaveGroup(
    groupId: string,
    userId: string
  ): Promise<{ left: boolean; groupDeleted: boolean }> {
    const key = this.membershipKey(groupId, userId);
    const membership = this.memberships.get(key);
    if (!membership) return { left: false, groupDeleted: false };

    if (membership.role === 'HOST') {
      const total = Array.from(this.memberships.values()).filter(
        (m) => m.groupId === groupId
      ).length;
      if (total > 1) {
        throw new AppError(
          'Hosts cannot leave while other members remain in the group. Remove members or disband the group instead.',
          400,
          'HOST_CANNOT_LEAVE_WITH_MEMBERS'
        );
      }
      await this.deleteGroup(groupId);
      return { left: true, groupDeleted: true };
    }

    this.memberships.delete(key);
    return { left: true, groupDeleted: false };
  }
}
