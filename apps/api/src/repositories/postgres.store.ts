import type pg from 'pg';
import {
  DEMO_PAYMENT_NOTICE,
  type AuthUserDto,
  type CartItemCustomizationSelectionDto,
  type DeliveryTrackingEventDto,
  type DeliveryTrackingStage,
  type DietaryStyle,
  type DiningCostEstimateDto,
  type DiningHandoffStatus,
  type DiningPlanDto,
  type DiningPlanStatus,
  type DiningShortlistItemDto,
  type GroupDetailDto,
  type GroupInvitationDto,
  type GroupMemberDto,
  type GroupOrderDto,
  type GroupOrderStatus,
  type GroupPreferenceSummaryDto,
  type GroupRole,
  type GroupSummaryDto,
  type InvitationPreviewDto,
  type MemberGroupPreferenceDto,
  type MenuCategoryDto,
  type OrderCartItemDto,
  type OrderCostBreakdownDto,
  type OrderFulfillmentType,
  type OrderParticipantSummaryDto,
  type OrderStatusHistoryDto,
  type ParticipantPaymentStatus,
  type PaymentAllocationDto,
  type PaymentAttemptDto,
  type PaymentAttemptStatus,
  type PaymentLedgerEntryDto,
  type PaymentLedgerEventType,
  type PaymentMethodPlaceholder,
  type PaymentOrderSnapshotDto,
  type PaymentOrderSnapshotItemDto,
  type PaymentRefundDto,
  type PaymentRefundStatus,
  type PaymentReminderDto,
  type PaymentSessionDto,
  type PaymentSessionStatus,
  type PaymentSplitStrategy,
  type RecommendationEcosystem,
  type RecommendationGenerationMode,
  type RecommendationItemDto,
  type RecommendationSessionDto,
  type RestaurantDto,
  type RestaurantProviderMetaDto,
  type UpdateDiningPlanPayload,
  type UpdateGroupOrderPayload,
  type UpdateMemberPreferencePayload,
  type UserProfileDto,
  type VotingOptionDto,
  type VotingSessionDto,
  type VotingSessionStatus
} from '@squadchoice/shared';
import {
  buildEffectiveMemberPreference,
  resolveMergedMemberPreferenceUpdate
} from '../engine/constraints.js';
import {
  calculateOrderCostBreakdown,
  resolveParticipantEffectiveBudgetUsd
} from '../engine/orderCost.js';
import { toCents } from '../engine/paymentAllocation.js';
import { AppError } from '../utils/apiResponse.js';
import {
  buildPaymentReconciliation,
  deriveDiningVotingState,
  derivePaymentSessionStatusAfterRefund,
  isPaymentSessionExpired,
  NON_EXPIRABLE_PAYMENT_STATUSES,
  VALID_ORDER_TRANSITIONS,
  type AddDeliveryTrackingEventInput,
  type AddOrderCartItemInput,
  type ApplyPaymentStrategyInput,
  type CancelPaymentSessionInput,
  type CreateDiningPlanInput,
  type CreateGroupInput,
  type CreateGroupOrderInput,
  type CreateInvitationInput,
  type CreatePaymentReminderInput,
  type CreatePaymentSessionInput,
  type CreateRecommendationSessionInput,
  type CreateUserInput,
  type CreateVotingSessionInput,
  type DataStore,
  type GroupPreferencesContext,
  type LinkDiningVotingSessionInput,
  type MembershipRecord,
  type RecordDiningHandoffInput,
  type RecordPaymentAttemptInput,
  type RefundPaymentAllocationInput,
  type RemoveOrderCartItemInput,
  type SaveDiningShortlistInput,
  type StoredUserWithHash,
  type TransitionGroupOrderStatusInput,
  type UpdateGroupInput,
  type UpdateOrderCartItemInput,
  type UpdateProfileInput
} from './types.js';

interface DbUserRow {
  id: string;
  email: string;
  password_hash?: string;
  created_at: Date | string;
  full_name: string;
  avatar_url: string | null;
  food_budget: string | number | null;
  dietary_preferences: string[];
  favourite_cuisines: string[];
  food_restrictions: string[];
  profile_updated_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNumberOrNull(value: string | number | null): number | null {
  if (value === null || value === undefined) return null;
  return typeof value === 'number' ? value : Number(value);
}

function mapProfileRow(row: DbUserRow): UserProfileDto {
  return {
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    foodBudget: toNumberOrNull(row.food_budget),
    dietaryPreferences: row.dietary_preferences ?? [],
    favouriteCuisines: row.favourite_cuisines ?? [],
    foodRestrictions: row.food_restrictions ?? [],
    updatedAt: toIso(row.profile_updated_at)
  };
}

function mapAuthUserRow(row: DbUserRow): AuthUserDto {
  return {
    id: row.id,
    email: row.email,
    createdAt: toIso(row.created_at),
    profile: mapProfileRow(row)
  };
}

function computeWinningOptionIds(
  status: VotingSessionStatus,
  isExpired: boolean,
  options: VotingOptionDto[]
): string[] {
  if (status !== 'CLOSED' && !isExpired) return [];
  const maxVotes = options.reduce((max, opt) => Math.max(max, opt.voteCount), 0);
  if (maxVotes <= 0) return [];
  return options.filter((opt) => opt.voteCount === maxVotes).map((opt) => opt.id);
}

export class PostgresDataStore implements DataStore {
  constructor(private readonly pool: pg.Pool) {}

  public async findUserByEmail(email: string): Promise<StoredUserWithHash | null> {
    const result = await this.pool.query<DbUserRow>(
      `
      SELECT
        u.id,
        u.email,
        u.password_hash,
        u.created_at,
        p.full_name,
        p.avatar_url,
        p.food_budget,
        p.dietary_preferences,
        p.favourite_cuisines,
        p.food_restrictions,
        p.updated_at AS profile_updated_at
      FROM users u
      INNER JOIN user_profiles p ON p.user_id = u.id
      WHERE lower(u.email) = lower($1)
      LIMIT 1
      `,
      [email]
    );

    const row = result.rows[0];
    if (!row || !row.password_hash) return null;

    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      createdAt: toIso(row.created_at),
      profile: mapProfileRow(row)
    };
  }

  public async findUserById(userId: string): Promise<AuthUserDto | null> {
    const result = await this.pool.query<DbUserRow>(
      `
      SELECT
        u.id,
        u.email,
        u.created_at,
        p.full_name,
        p.avatar_url,
        p.food_budget,
        p.dietary_preferences,
        p.favourite_cuisines,
        p.food_restrictions,
        p.updated_at AS profile_updated_at
      FROM users u
      INNER JOIN user_profiles p ON p.user_id = u.id
      WHERE u.id = $1
      LIMIT 1
      `,
      [userId]
    );

    const row = result.rows[0];
    return row ? mapAuthUserRow(row) : null;
  }

  public async createUserWithProfile(input: CreateUserInput): Promise<AuthUserDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const userResult = await client.query<{ id: string; email: string; created_at: Date }>(
        `
        INSERT INTO users (email, password_hash)
        VALUES ($1, $2)
        RETURNING id, email, created_at
        `,
        [input.email, input.passwordHash]
      );
      const user = userResult.rows[0];

      const profileResult = await client.query<{
        full_name: string;
        avatar_url: string | null;
        food_budget: string | null;
        dietary_preferences: string[];
        favourite_cuisines: string[];
        food_restrictions: string[];
        updated_at: Date;
      }>(
        `
        INSERT INTO user_profiles (
          user_id,
          full_name,
          avatar_url,
          food_budget,
          dietary_preferences,
          favourite_cuisines,
          food_restrictions
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING
          full_name,
          avatar_url,
          food_budget,
          dietary_preferences,
          favourite_cuisines,
          food_restrictions,
          updated_at
        `,
        [
          user.id,
          input.fullName,
          input.avatarUrl,
          input.foodBudget,
          input.dietaryPreferences,
          input.favouriteCuisines,
          input.foodRestrictions
        ]
      );

      await client.query('COMMIT');
      const profile = profileResult.rows[0];

      return {
        id: user.id,
        email: user.email,
        createdAt: toIso(user.created_at),
        profile: {
          fullName: profile.full_name,
          avatarUrl: profile.avatar_url,
          foodBudget: toNumberOrNull(profile.food_budget),
          dietaryPreferences: profile.dietary_preferences,
          favouriteCuisines: profile.favourite_cuisines,
          foodRestrictions: profile.food_restrictions,
          updatedAt: toIso(profile.updated_at)
        }
      };
    } catch (error) {
      await client.query('ROLLBACK');
      const pgCode = (error as { code?: string }).code;
      if (pgCode === '23505') {
        throw new AppError(
          'An account with this email address already exists.',
          409,
          'EMAIL_ALREADY_EXISTS'
        );
      }
      throw error;
    } finally {
      client.release();
    }
  }

  public async updateUserProfile(
    userId: string,
    input: UpdateProfileInput
  ): Promise<AuthUserDto | null> {
    const result = await this.pool.query(
      `
      UPDATE user_profiles
      SET
        full_name = $2,
        avatar_url = $3,
        food_budget = $4,
        dietary_preferences = $5,
        favourite_cuisines = $6,
        food_restrictions = $7,
        updated_at = now()
      WHERE user_id = $1
      RETURNING user_id
      `,
      [
        userId,
        input.fullName,
        input.avatarUrl,
        input.foodBudget,
        input.dietaryPreferences,
        input.favouriteCuisines,
        input.foodRestrictions
      ]
    );

    if (result.rowCount === 0) return null;
    return this.findUserById(userId);
  }

  public async createGroupWithHostAndInvite(input: CreateGroupInput): Promise<GroupDetailDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const groupResult = await client.query<{ id: string }>(
        `
        INSERT INTO groups (name, description, max_budget_per_person, host_user_id)
        VALUES ($1, $2, $3, $4)
        RETURNING id
        `,
        [input.name, input.description, input.maxBudgetPerPerson, input.hostUserId]
      );
      const groupId = groupResult.rows[0].id;

      await client.query(
        `
        INSERT INTO group_memberships (group_id, user_id, role)
        VALUES ($1, $2, 'HOST')
        `,
        [groupId, input.hostUserId]
      );

      await client.query(
        `
        INSERT INTO group_invitations (group_id, code, created_by_user_id)
        VALUES ($1, $2, $3)
        `,
        [groupId, input.initialInviteCode, input.hostUserId]
      );

      await client.query('COMMIT');
      const detail = await this.getGroupDetailForUser(groupId, input.hostUserId);
      if (!detail) {
        throw new AppError('Failed to load newly created group.', 500, 'GROUP_LOAD_FAILED');
      }
      return detail;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  public async listGroupsForUser(userId: string): Promise<GroupSummaryDto[]> {
    const result = await this.pool.query<{
      id: string;
      name: string;
      description: string;
      max_budget_per_person: string;
      role: GroupRole;
      created_at: Date;
      updated_at: Date;
      host_user_id: string;
      host_full_name: string;
      host_avatar_url: string | null;
      member_count: string;
      active_invitation_code: string | null;
    }>(
      `
      SELECT
        g.id,
        g.name,
        g.description,
        g.max_budget_per_person,
        my_m.role,
        g.created_at,
        g.updated_at,
        g.host_user_id,
        hp.full_name AS host_full_name,
        hp.avatar_url AS host_avatar_url,
        (SELECT count(*) FROM group_memberships gm WHERE gm.group_id = g.id)::text AS member_count,
        (
          SELECT gi.code
          FROM group_invitations gi
          WHERE gi.group_id = g.id
            AND gi.is_active = true
            AND (gi.expires_at IS NULL OR gi.expires_at > now())
            AND (gi.max_uses IS NULL OR gi.uses_count < gi.max_uses)
          ORDER BY gi.created_at DESC
          LIMIT 1
        ) AS active_invitation_code
      FROM group_memberships my_m
      INNER JOIN groups g ON g.id = my_m.group_id
      INNER JOIN user_profiles hp ON hp.user_id = g.host_user_id
      WHERE my_m.user_id = $1
      ORDER BY g.updated_at DESC
      `,
      [userId]
    );

    return result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      maxBudgetPerPerson: Number(row.max_budget_per_person),
      role: row.role,
      memberCount: Number(row.member_count),
      host: {
        userId: row.host_user_id,
        fullName: row.host_full_name,
        avatarUrl: row.host_avatar_url
      },
      activeInvitationCode: row.active_invitation_code,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at)
    }));
  }

  public async getGroupDetailForUser(
    groupId: string,
    userId: string
  ): Promise<GroupDetailDto | null> {
    const groupRes = await this.pool.query<{
      id: string;
      name: string;
      description: string;
      max_budget_per_person: string;
      host_user_id: string;
      host_full_name: string;
      host_avatar_url: string | null;
      current_user_role: GroupRole;
      created_at: Date;
      updated_at: Date;
    }>(
      `
      SELECT
        g.id,
        g.name,
        g.description,
        g.max_budget_per_person,
        g.host_user_id,
        hp.full_name AS host_full_name,
        hp.avatar_url AS host_avatar_url,
        my_m.role AS current_user_role,
        g.created_at,
        g.updated_at
      FROM groups g
      INNER JOIN group_memberships my_m ON my_m.group_id = g.id AND my_m.user_id = $2
      INNER JOIN user_profiles hp ON hp.user_id = g.host_user_id
      WHERE g.id = $1
      LIMIT 1
      `,
      [groupId, userId]
    );

    const group = groupRes.rows[0];
    if (!group) return null;

    const membersRes = await this.pool.query<{
      user_id: string;
      role: GroupRole;
      joined_at: Date;
      full_name: string;
      avatar_url: string | null;
      food_budget: string | null;
      dietary_preferences: string[];
      favourite_cuisines: string[];
      food_restrictions: string[];
      profile_updated_at: Date;
    }>(
      `
      SELECT
        gm.user_id,
        gm.role,
        gm.joined_at,
        p.full_name,
        p.avatar_url,
        p.food_budget,
        p.dietary_preferences,
        p.favourite_cuisines,
        p.food_restrictions,
        p.updated_at AS profile_updated_at
      FROM group_memberships gm
      INNER JOIN user_profiles p ON p.user_id = gm.user_id
      WHERE gm.group_id = $1
      ORDER BY (gm.role = 'HOST') DESC, gm.joined_at ASC
      `,
      [groupId]
    );

    const invitesRes = await this.pool.query<{
      id: string;
      group_id: string;
      code: string;
      is_active: boolean;
      uses_count: number;
      max_uses: number | null;
      expires_at: Date | null;
      created_at: Date;
    }>(
      `
      SELECT id, group_id, code, is_active, uses_count, max_uses, expires_at, created_at
      FROM group_invitations
      WHERE group_id = $1
      ORDER BY is_active DESC, created_at DESC
      `,
      [groupId]
    );

    const members: GroupMemberDto[] = membersRes.rows.map((m) => ({
      userId: m.user_id,
      role: m.role,
      joinedAt: toIso(m.joined_at),
      profile: {
        fullName: m.full_name,
        avatarUrl: m.avatar_url,
        foodBudget: toNumberOrNull(m.food_budget),
        dietaryPreferences: m.dietary_preferences ?? [],
        favouriteCuisines: m.favourite_cuisines ?? [],
        foodRestrictions: m.food_restrictions ?? [],
        updatedAt: toIso(m.profile_updated_at)
      }
    }));

    const invitations: GroupInvitationDto[] = invitesRes.rows.map((inv) => ({
      id: inv.id,
      groupId: inv.group_id,
      code: inv.code,
      isActive: inv.is_active,
      usesCount: inv.uses_count,
      maxUses: inv.max_uses,
      expiresAt: inv.expires_at ? toIso(inv.expires_at) : null,
      createdAt: toIso(inv.created_at)
    }));

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      maxBudgetPerPerson: Number(group.max_budget_per_person),
      currentUserRole: group.current_user_role,
      host: {
        userId: group.host_user_id,
        fullName: group.host_full_name,
        avatarUrl: group.host_avatar_url
      },
      memberCount: members.length,
      members,
      invitations,
      createdAt: toIso(group.created_at),
      updatedAt: toIso(group.updated_at)
    };
  }

  public async getMembership(groupId: string, userId: string): Promise<MembershipRecord | null> {
    const result = await this.pool.query<{
      group_id: string;
      user_id: string;
      role: GroupRole;
      joined_at: Date;
    }>(
      `
      SELECT group_id, user_id, role, joined_at
      FROM group_memberships
      WHERE group_id = $1 AND user_id = $2
      LIMIT 1
      `,
      [groupId, userId]
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      groupId: row.group_id,
      userId: row.user_id,
      role: row.role,
      joinedAt: toIso(row.joined_at)
    };
  }

  public async updateGroup(groupId: string, input: UpdateGroupInput): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [groupId];
    let idx = 2;

    if (input.name !== undefined) {
      fields.push(`name = $${idx++}`);
      values.push(input.name);
    }
    if (input.description !== undefined) {
      fields.push(`description = $${idx++}`);
      values.push(input.description);
    }
    if (input.maxBudgetPerPerson !== undefined) {
      fields.push(`max_budget_per_person = $${idx++}`);
      values.push(input.maxBudgetPerPerson);
    }

    if (fields.length === 0) return;

    fields.push('updated_at = now()');
    await this.pool.query(
      `UPDATE groups SET ${fields.join(', ')} WHERE id = $1`,
      values
    );
  }

  public async deleteGroup(groupId: string): Promise<void> {
    await this.pool.query('DELETE FROM groups WHERE id = $1', [groupId]);
  }

  public async createInvitation(input: CreateInvitationInput): Promise<GroupInvitationDto> {
    const result = await this.pool.query<{
      id: string;
      group_id: string;
      code: string;
      is_active: boolean;
      uses_count: number;
      max_uses: number | null;
      expires_at: Date | null;
      created_at: Date;
    }>(
      `
      INSERT INTO group_invitations (group_id, code, created_by_user_id, max_uses, expires_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, group_id, code, is_active, uses_count, max_uses, expires_at, created_at
      `,
      [input.groupId, input.code, input.createdByUserId, input.maxUses, input.expiresAt]
    );

    const inv = result.rows[0];
    return {
      id: inv.id,
      groupId: inv.group_id,
      code: inv.code,
      isActive: inv.is_active,
      usesCount: inv.uses_count,
      maxUses: inv.max_uses,
      expiresAt: inv.expires_at ? toIso(inv.expires_at) : null,
      createdAt: toIso(inv.created_at)
    };
  }

  public async revokeInvitation(
    groupId: string,
    invitationId: string
  ): Promise<GroupInvitationDto | null> {
    const result = await this.pool.query<{
      id: string;
      group_id: string;
      code: string;
      is_active: boolean;
      uses_count: number;
      max_uses: number | null;
      expires_at: Date | null;
      created_at: Date;
    }>(
      `
      UPDATE group_invitations
      SET is_active = false
      WHERE id = $1 AND group_id = $2
      RETURNING id, group_id, code, is_active, uses_count, max_uses, expires_at, created_at
      `,
      [invitationId, groupId]
    );

    const inv = result.rows[0];
    if (!inv) return null;
    return {
      id: inv.id,
      groupId: inv.group_id,
      code: inv.code,
      isActive: inv.is_active,
      usesCount: inv.uses_count,
      maxUses: inv.max_uses,
      expiresAt: inv.expires_at ? toIso(inv.expires_at) : null,
      createdAt: toIso(inv.created_at)
    };
  }

  public async getInvitationPreview(
    code: string,
    userId: string
  ): Promise<InvitationPreviewDto | null> {
    const result = await this.pool.query<{
      code: string;
      is_active: boolean;
      expires_at: Date | null;
      max_uses: number | null;
      uses_count: number;
      group_id: string;
      group_name: string;
      group_description: string;
      max_budget_per_person: string;
      host_name: string;
      member_count: string;
      already_member: boolean;
    }>(
      `
      SELECT
        gi.code,
        gi.is_active,
        gi.expires_at,
        gi.max_uses,
        gi.uses_count,
        g.id AS group_id,
        g.name AS group_name,
        g.description AS group_description,
        g.max_budget_per_person,
        hp.full_name AS host_name,
        (SELECT count(*) FROM group_memberships gm WHERE gm.group_id = g.id)::text AS member_count,
        EXISTS (
          SELECT 1 FROM group_memberships gm2 WHERE gm2.group_id = g.id AND gm2.user_id = $2
        ) AS already_member
      FROM group_invitations gi
      INNER JOIN groups g ON g.id = gi.group_id
      INNER JOIN user_profiles hp ON hp.user_id = g.host_user_id
      WHERE gi.code = $1
      LIMIT 1
      `,
      [code, userId]
    );

    const row = result.rows[0];
    if (!row) return null;

    if (!row.is_active) {
      throw new AppError('This invitation code has been revoked.', 410, 'INVITATION_REVOKED');
    }
    if (row.expires_at && row.expires_at.getTime() <= Date.now()) {
      throw new AppError('This invitation code has expired.', 410, 'INVITATION_EXPIRED');
    }
    if (row.max_uses !== null && row.uses_count >= row.max_uses) {
      throw new AppError(
        'This invitation code has reached its maximum number of uses.',
        410,
        'INVITATION_EXHAUSTED'
      );
    }

    return {
      code: row.code,
      groupId: row.group_id,
      groupName: row.group_name,
      groupDescription: row.group_description,
      maxBudgetPerPerson: Number(row.max_budget_per_person),
      memberCount: Number(row.member_count),
      hostName: row.host_name,
      alreadyMember: row.already_member
    };
  }

  public async joinGroupByCode(
    code: string,
    userId: string
  ): Promise<{ groupId: string; alreadyMember: boolean }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const inviteRes = await client.query<{
        id: string;
        group_id: string;
        is_active: boolean;
        expires_at: Date | null;
        max_uses: number | null;
        uses_count: number;
      }>(
        `
        SELECT id, group_id, is_active, expires_at, max_uses, uses_count
        FROM group_invitations
        WHERE code = $1
        FOR UPDATE
        `,
        [code]
      );

      const invite = inviteRes.rows[0];
      if (!invite) {
        throw new AppError('Invitation code not found.', 404, 'INVITATION_NOT_FOUND');
      }
      if (!invite.is_active) {
        throw new AppError('This invitation code has been revoked.', 410, 'INVITATION_REVOKED');
      }
      if (invite.expires_at && invite.expires_at.getTime() <= Date.now()) {
        throw new AppError('This invitation code has expired.', 410, 'INVITATION_EXPIRED');
      }
      if (invite.max_uses !== null && invite.uses_count >= invite.max_uses) {
        throw new AppError(
          'This invitation code has reached its maximum number of uses.',
          410,
          'INVITATION_EXHAUSTED'
        );
      }

      const existingMember = await client.query(
        'SELECT 1 FROM group_memberships WHERE group_id = $1 AND user_id = $2',
        [invite.group_id, userId]
      );

      if ((existingMember.rowCount ?? 0) > 0) {
        await client.query('ROLLBACK');
        return { groupId: invite.group_id, alreadyMember: true };
      }

      await client.query(
        `
        INSERT INTO group_memberships (group_id, user_id, role)
        VALUES ($1, $2, 'MEMBER')
        `,
        [invite.group_id, userId]
      );

      await client.query(
        `
        UPDATE group_invitations
        SET uses_count = uses_count + 1
        WHERE id = $1
        `,
        [invite.id]
      );

      await client.query('UPDATE groups SET updated_at = now() WHERE id = $1', [
        invite.group_id
      ]);

      await client.query('COMMIT');
      return { groupId: invite.group_id, alreadyMember: false };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  public async removeMember(groupId: string, targetUserId: string): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `
        DELETE FROM group_memberships
        WHERE group_id = $1 AND user_id = $2 AND role = 'MEMBER'
        `,
        [groupId, targetUserId]
      );
      const removed = (result.rowCount ?? 0) > 0;
      if (removed) {
        await client.query(
          'DELETE FROM group_member_preferences WHERE group_id = $1 AND user_id = $2',
          [groupId, targetUserId]
        );
      }
      await client.query('COMMIT');
      return removed;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  public async leaveGroup(
    groupId: string,
    userId: string
  ): Promise<{ left: boolean; groupDeleted: boolean }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const memberRes = await client.query<{ role: GroupRole }>(
        `
        SELECT role
        FROM group_memberships
        WHERE group_id = $1 AND user_id = $2
        FOR UPDATE
        `,
        [groupId, userId]
      );
      const member = memberRes.rows[0];
      if (!member) {
        await client.query('ROLLBACK');
        return { left: false, groupDeleted: false };
      }

      if (member.role === 'HOST') {
        const countRes = await client.query<{ total: string }>(
          'SELECT count(*)::text AS total FROM group_memberships WHERE group_id = $1',
          [groupId]
        );
        const totalMembers = Number(countRes.rows[0]?.total ?? 0);
        if (totalMembers > 1) {
          throw new AppError(
            'Hosts cannot leave while other members remain in the group. Remove members or disband the group instead.',
            400,
            'HOST_CANNOT_LEAVE_WITH_MEMBERS'
          );
        }

        await client.query('DELETE FROM groups WHERE id = $1', [groupId]);
        await client.query('COMMIT');
        return { left: true, groupDeleted: true };
      }

      await client.query(
        'DELETE FROM group_memberships WHERE group_id = $1 AND user_id = $2',
        [groupId, userId]
      );
      await client.query(
        'DELETE FROM group_member_preferences WHERE group_id = $1 AND user_id = $2',
        [groupId, userId]
      );
      await client.query('UPDATE groups SET updated_at = now() WHERE id = $1', [groupId]);
      await client.query('COMMIT');
      return { left: true, groupDeleted: false };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // ==========================================
  // Part 3: SquadAI Preferences, Recommendations & Voting
  // ==========================================

  public async getGroupPreferencesContext(
    groupId: string
  ): Promise<GroupPreferencesContext | null> {
    const groupRes = await this.pool.query<{
      id: string;
      name: string;
      max_budget_per_person: string;
    }>('SELECT id, name, max_budget_per_person FROM groups WHERE id = $1 LIMIT 1', [groupId]);

    const group = groupRes.rows[0];
    if (!group) return null;

    const rowsRes = await this.pool.query<{
      user_id: string;
      role: GroupRole;
      full_name: string;
      avatar_url: string | null;
      food_budget: string | null;
      profile_dietary_preferences: string[];
      profile_favourite_cuisines: string[];
      profile_food_restrictions: string[];
      profile_updated_at: Date;
      pref_id: string | null;
      preferred_cuisines: string[] | null;
      dietary_style: DietaryStyle | null;
      dietary_restrictions: string[] | null;
      food_allergies: string[] | null;
      max_individual_budget: string | null;
      preferred_food_categories: string[] | null;
      disliked_ingredients: string[] | null;
      ambience_preferences: string[] | null;
      additional_notes: string | null;
      pref_updated_at: Date | null;
    }>(
      `
      SELECT
        gm.user_id,
        gm.role,
        p.full_name,
        p.avatar_url,
        p.food_budget,
        p.dietary_preferences AS profile_dietary_preferences,
        p.favourite_cuisines AS profile_favourite_cuisines,
        p.food_restrictions AS profile_food_restrictions,
        p.updated_at AS profile_updated_at,
        gmp.id AS pref_id,
        gmp.preferred_cuisines,
        gmp.dietary_style,
        gmp.dietary_restrictions,
        gmp.food_allergies,
        gmp.max_individual_budget,
        gmp.preferred_food_categories,
        gmp.disliked_ingredients,
        gmp.ambience_preferences,
        gmp.additional_notes,
        gmp.updated_at AS pref_updated_at
      FROM group_memberships gm
      INNER JOIN user_profiles p ON p.user_id = gm.user_id
      LEFT JOIN group_member_preferences gmp
        ON gmp.group_id = gm.group_id AND gmp.user_id = gm.user_id
      WHERE gm.group_id = $1
      ORDER BY (gm.role = 'HOST') DESC, gm.joined_at ASC
      `,
      [groupId]
    );

    const members: MemberGroupPreferenceDto[] = rowsRes.rows.map((row) =>
      buildEffectiveMemberPreference({
        groupId,
        userId: row.user_id,
        role: row.role,
        profile: {
          fullName: row.full_name,
          avatarUrl: row.avatar_url,
          foodBudget: toNumberOrNull(row.food_budget),
          dietaryPreferences: row.profile_dietary_preferences ?? [],
          favouriteCuisines: row.profile_favourite_cuisines ?? [],
          foodRestrictions: row.profile_food_restrictions ?? [],
          updatedAt: toIso(row.profile_updated_at)
        },
        custom: row.pref_id
          ? {
              preferredCuisines: row.preferred_cuisines ?? [],
              dietaryStyle: row.dietary_style ?? 'omnivore',
              dietaryRestrictions: row.dietary_restrictions ?? [],
              foodAllergies: row.food_allergies ?? [],
              maxIndividualBudget: toNumberOrNull(row.max_individual_budget),
              preferredFoodCategories: row.preferred_food_categories ?? [],
              dislikedIngredients: row.disliked_ingredients ?? [],
              ambiencePreferences: row.ambience_preferences ?? [],
              additionalNotes: row.additional_notes ?? '',
              updatedAt: toIso(row.pref_updated_at ?? row.profile_updated_at)
            }
          : null
      })
    );

    return {
      groupId: group.id,
      groupName: group.name,
      maxBudgetPerPerson: Number(group.max_budget_per_person),
      members
    };
  }

  public async upsertMemberGroupPreference(
    groupId: string,
    userId: string,
    input: UpdateMemberPreferencePayload
  ): Promise<MemberGroupPreferenceDto | null> {
    const currentCtx = await this.getGroupPreferencesContext(groupId);
    const currentMember = currentCtx?.members.find((m) => m.userId === userId);
    if (!currentMember) {
      return null;
    }

    const merged = resolveMergedMemberPreferenceUpdate(currentMember, input);

    await this.pool.query(
      `
      INSERT INTO group_member_preferences (
        group_id,
        user_id,
        preferred_cuisines,
        dietary_style,
        dietary_restrictions,
        food_allergies,
        max_individual_budget,
        preferred_food_categories,
        disliked_ingredients,
        ambience_preferences,
        additional_notes,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
      ON CONFLICT (group_id, user_id)
      DO UPDATE SET
        preferred_cuisines = EXCLUDED.preferred_cuisines,
        dietary_style = EXCLUDED.dietary_style,
        dietary_restrictions = EXCLUDED.dietary_restrictions,
        food_allergies = EXCLUDED.food_allergies,
        max_individual_budget = EXCLUDED.max_individual_budget,
        preferred_food_categories = EXCLUDED.preferred_food_categories,
        disliked_ingredients = EXCLUDED.disliked_ingredients,
        ambience_preferences = EXCLUDED.ambience_preferences,
        additional_notes = EXCLUDED.additional_notes,
        updated_at = now()
      `,
      [
        groupId,
        userId,
        merged.preferredCuisines,
        merged.dietaryStyle,
        merged.dietaryRestrictions,
        merged.foodAllergies,
        merged.maxIndividualBudget,
        merged.preferredFoodCategories,
        merged.dislikedIngredients,
        merged.ambiencePreferences,
        merged.additionalNotes
      ]
    );

    const ctx = await this.getGroupPreferencesContext(groupId);
    return ctx?.members.find((m) => m.userId === userId) ?? null;
  }

  public async saveGroupPreferenceSummary(summary: GroupPreferenceSummaryDto): Promise<void> {
    await this.pool.query(
      `
      INSERT INTO group_preference_summaries (group_id, summary_json, compatibility_index, member_count, updated_at)
      VALUES ($1, $2::jsonb, $3, $4, now())
      ON CONFLICT (group_id)
      DO UPDATE SET
        summary_json = EXCLUDED.summary_json,
        compatibility_index = EXCLUDED.compatibility_index,
        member_count = EXCLUDED.member_count,
        updated_at = now()
      `,
      [summary.groupId, JSON.stringify(summary), summary.compatibilityIndex, summary.totalMembers]
    );
  }

  public async createRecommendationSession(
    input: CreateRecommendationSessionInput
  ): Promise<RecommendationSessionDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const sessionRes = await client.query<{ id: string; created_at: Date }>(
        `
        INSERT INTO recommendation_sessions (
          group_id,
          created_by_user_id,
          ecosystem,
          generation_mode,
          provider_label,
          fallback_reason,
          summary_snapshot
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
        RETURNING id, created_at
        `,
        [
          input.groupId,
          input.createdByUserId,
          input.ecosystem,
          input.mode,
          input.providerLabel,
          input.fallbackReason,
          JSON.stringify(input.summarySnapshot)
        ]
      );
      const session = sessionRes.rows[0];

      const storedResults: RecommendationItemDto[] = [];
      for (const item of input.results) {
        const resRow = await client.query<{ id: string }>(
          `
          INSERT INTO recommendation_results (
            session_id,
            rank,
            title,
            cuisine,
            category,
            dietary_tags,
            estimated_budget,
            overall_score,
            members_satisfied,
            total_members,
            budget_score,
            dietary_score,
            preference_score,
            fairness_score,
            reasons,
            compromises,
            excluded_allergens,
            hard_constraints_passed
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
          RETURNING id
          `,
          [
            session.id,
            item.rank,
            item.title,
            item.cuisine,
            item.category,
            item.dietaryTags,
            item.estimatedBudgetPerPerson,
            item.overallCompatibilityScore,
            item.membersSatisfiedCount,
            item.totalMembersEvaluated,
            item.budgetCompatibilityScore,
            item.dietaryCompatibilityScore,
            item.preferenceCompatibilityScore,
            item.fairnessScore,
            item.reasons,
            item.compromises,
            item.excludedAllergens,
            item.hardConstraintsPassed
          ]
        );
        storedResults.push({
          ...item,
          id: resRow.rows[0].id
        });
      }

      await client.query('COMMIT');
      return {
        id: session.id,
        groupId: input.groupId,
        createdByUserId: input.createdByUserId,
        ecosystem: input.ecosystem,
        mode: input.mode,
        providerLabel: input.providerLabel,
        fallbackReason: input.fallbackReason,
        summarySnapshot: input.summarySnapshot,
        results: storedResults,
        createdAt: toIso(session.created_at)
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async loadResultsForSessions(
    sessionIds: string[]
  ): Promise<Map<string, RecommendationItemDto[]>> {
    const map = new Map<string, RecommendationItemDto[]>();
    if (sessionIds.length === 0) return map;

    const rowsRes = await this.pool.query<{
      id: string;
      session_id: string;
      rank: number;
      title: string;
      cuisine: string;
      category: string;
      dietary_tags: string[];
      estimated_budget: string;
      overall_score: string;
      members_satisfied: number;
      total_members: number;
      budget_score: string;
      dietary_score: string;
      preference_score: string;
      fairness_score: string;
      reasons: string[];
      compromises: string[];
      excluded_allergens: string[];
      hard_constraints_passed: boolean;
    }>(
      `
      SELECT *
      FROM recommendation_results
      WHERE session_id = ANY($1::uuid[])
      ORDER BY rank ASC
      `,
      [sessionIds]
    );

    for (const row of rowsRes.rows) {
      const list = map.get(row.session_id) ?? [];
      list.push({
        id: row.id,
        rank: row.rank,
        title: row.title,
        cuisine: row.cuisine,
        category: row.category,
        dietaryTags: row.dietary_tags ?? [],
        estimatedBudgetPerPerson: Number(row.estimated_budget),
        overallCompatibilityScore: Number(row.overall_score),
        membersSatisfiedCount: row.members_satisfied,
        totalMembersEvaluated: row.total_members,
        budgetCompatibilityScore: Number(row.budget_score),
        dietaryCompatibilityScore: Number(row.dietary_score),
        preferenceCompatibilityScore: Number(row.preference_score),
        fairnessScore: Number(row.fairness_score),
        reasons: row.reasons ?? [],
        compromises: row.compromises ?? [],
        excludedAllergens: row.excluded_allergens ?? [],
        hardConstraintsPassed: row.hard_constraints_passed
      });
      map.set(row.session_id, list);
    }
    return map;
  }

  public async listRecommendationSessions(groupId: string): Promise<RecommendationSessionDto[]> {
    const sessionsRes = await this.pool.query<{
      id: string;
      group_id: string;
      created_by_user_id: string;
      ecosystem: RecommendationEcosystem;
      generation_mode: RecommendationGenerationMode;
      provider_label: string;
      fallback_reason: string | null;
      summary_snapshot: GroupPreferenceSummaryDto;
      created_at: Date;
    }>(
      `
      SELECT *
      FROM recommendation_sessions
      WHERE group_id = $1
      ORDER BY created_at DESC
      LIMIT 15
      `,
      [groupId]
    );

    const resultsMap = await this.loadResultsForSessions(
      sessionsRes.rows.map((row) => row.id)
    );

    return sessionsRes.rows.map((row) => ({
      id: row.id,
      groupId: row.group_id,
      createdByUserId: row.created_by_user_id,
      ecosystem: row.ecosystem,
      mode: row.generation_mode,
      providerLabel: row.provider_label,
      fallbackReason: row.fallback_reason,
      summarySnapshot: row.summary_snapshot,
      results: resultsMap.get(row.id) ?? [],
      createdAt: toIso(row.created_at)
    }));
  }

  public async getRecommendationSession(
    groupId: string,
    sessionId: string
  ): Promise<RecommendationSessionDto | null> {
    const res = await this.pool.query<{
      id: string;
      group_id: string;
      created_by_user_id: string;
      ecosystem: RecommendationEcosystem;
      generation_mode: RecommendationGenerationMode;
      provider_label: string;
      fallback_reason: string | null;
      summary_snapshot: GroupPreferenceSummaryDto;
      created_at: Date;
    }>(
      `
      SELECT *
      FROM recommendation_sessions
      WHERE id = $1 AND group_id = $2
      LIMIT 1
      `,
      [sessionId, groupId]
    );
    const row = res.rows[0];
    if (!row) return null;

    const resultsMap = await this.loadResultsForSessions([row.id]);
    return {
      id: row.id,
      groupId: row.group_id,
      createdByUserId: row.created_by_user_id,
      ecosystem: row.ecosystem,
      mode: row.generation_mode,
      providerLabel: row.provider_label,
      fallbackReason: row.fallback_reason,
      summarySnapshot: row.summary_snapshot,
      results: resultsMap.get(row.id) ?? [],
      createdAt: toIso(row.created_at)
    };
  }

  public async createVotingSession(input: CreateVotingSessionInput): Promise<VotingSessionDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const sessionRes = await client.query<{ id: string }>(
        `
        INSERT INTO voting_sessions (
          group_id,
          created_by_user_id,
          title,
          description,
          ecosystem,
          closes_at
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
        `,
        [
          input.groupId,
          input.createdByUserId,
          input.title,
          input.description,
          input.ecosystem,
          input.closesAt
        ]
      );
      const votingSessionId = sessionRes.rows[0].id;

      for (let i = 0; i < input.options.length; i += 1) {
        const opt = input.options[i];
        await client.query(
          `
          INSERT INTO voting_options (
            voting_session_id,
            recommendation_result_id,
            title,
            description,
            sort_order
          )
          VALUES ($1, $2, $3, $4, $5)
          `,
          [
            votingSessionId,
            opt.recommendationResultId ?? null,
            opt.title,
            opt.description ?? '',
            i
          ]
        );
      }

      await client.query('COMMIT');
      const loaded = await this.getVotingSession(
        input.groupId,
        votingSessionId,
        input.createdByUserId
      );
      if (!loaded) {
        throw new AppError('Failed to load created voting session.', 500, 'VOTING_LOAD_FAILED');
      }
      return loaded;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async hydrateVotingSessions(
    groupId: string,
    viewerUserId: string,
    sessions: Array<{
      id: string;
      group_id: string;
      created_by_user_id: string;
      title: string;
      description: string;
      ecosystem: RecommendationEcosystem;
      status: VotingSessionStatus;
      closes_at: Date | null;
      closed_at: Date | null;
      created_at: Date;
    }>
  ): Promise<VotingSessionDto[]> {
    if (sessions.length === 0) return [];

    const sessionIds = sessions.map((s) => s.id);
    const eligibleRes = await this.pool.query<{ total: string }>(
      'SELECT count(*)::text AS total FROM group_memberships WHERE group_id = $1',
      [groupId]
    );
    const eligibleVotersCount = Number(eligibleRes.rows[0]?.total ?? 0);

    const optionsRes = await this.pool.query<{
      id: string;
      voting_session_id: string;
      recommendation_result_id: string | null;
      title: string;
      description: string;
      sort_order: number;
      vote_count: string;
    }>(
      `
      SELECT
        vo.id,
        vo.voting_session_id,
        vo.recommendation_result_id,
        vo.title,
        vo.description,
        vo.sort_order,
        count(vv.id)::text AS vote_count
      FROM voting_options vo
      LEFT JOIN voting_votes vv ON vv.option_id = vo.id
      WHERE vo.voting_session_id = ANY($1::uuid[])
      GROUP BY vo.id
      ORDER BY vo.sort_order ASC
      `,
      [sessionIds]
    );

    const myVotesRes = await this.pool.query<{
      voting_session_id: string;
      option_id: string;
    }>(
      `
      SELECT voting_session_id, option_id
      FROM voting_votes
      WHERE voting_session_id = ANY($1::uuid[]) AND user_id = $2
      `,
      [sessionIds, viewerUserId]
    );
    const myVoteMap = new Map(
      myVotesRes.rows.map((v) => [v.voting_session_id, v.option_id])
    );

    const optionsBySession = new Map<
      string,
      Array<{
        id: string;
        votingSessionId: string;
        recommendationResultId: string | null;
        title: string;
        description: string;
        sortOrder: number;
        voteCount: number;
      }>
    >();

    for (const row of optionsRes.rows) {
      const list = optionsBySession.get(row.voting_session_id) ?? [];
      list.push({
        id: row.id,
        votingSessionId: row.voting_session_id,
        recommendationResultId: row.recommendation_result_id,
        title: row.title,
        description: row.description,
        sortOrder: row.sort_order,
        voteCount: Number(row.vote_count)
      });
      optionsBySession.set(row.voting_session_id, list);
    }

    return sessions.map((s) => {
      const rawOptions = optionsBySession.get(s.id) ?? [];
      const totalVotes = rawOptions.reduce((sum, opt) => sum + opt.voteCount, 0);
      const options: VotingOptionDto[] = rawOptions.map((opt) => ({
        ...opt,
        voteShare: totalVotes > 0 ? Math.round((opt.voteCount / totalVotes) * 100) : 0
      }));
      const isExpired = Boolean(s.closes_at && s.closes_at.getTime() <= Date.now());
      const effectiveStatus: VotingSessionStatus =
        s.status === 'CLOSED' || isExpired ? 'CLOSED' : 'OPEN';

      return {
        id: s.id,
        groupId: s.group_id,
        createdByUserId: s.created_by_user_id,
        title: s.title,
        description: s.description,
        ecosystem: s.ecosystem,
        status: effectiveStatus,
        singleChoice: true,
        closesAt: s.closes_at ? toIso(s.closes_at) : null,
        closedAt: s.closed_at ? toIso(s.closed_at) : null,
        isExpired,
        totalVotes,
        eligibleVotersCount,
        userVotedOptionId: myVoteMap.get(s.id) ?? null,
        winningOptionIds: computeWinningOptionIds(effectiveStatus, isExpired, options),
        options,
        createdAt: toIso(s.created_at)
      };
    });
  }

  public async listVotingSessions(
    groupId: string,
    viewerUserId: string
  ): Promise<VotingSessionDto[]> {
    const res = await this.pool.query<{
      id: string;
      group_id: string;
      created_by_user_id: string;
      title: string;
      description: string;
      ecosystem: RecommendationEcosystem;
      status: VotingSessionStatus;
      closes_at: Date | null;
      closed_at: Date | null;
      created_at: Date;
    }>(
      `
      SELECT *
      FROM voting_sessions
      WHERE group_id = $1
      ORDER BY created_at DESC
      LIMIT 20
      `,
      [groupId]
    );

    return this.hydrateVotingSessions(groupId, viewerUserId, res.rows);
  }

  public async getVotingSession(
    groupId: string,
    votingSessionId: string,
    viewerUserId: string
  ): Promise<VotingSessionDto | null> {
    const res = await this.pool.query<{
      id: string;
      group_id: string;
      created_by_user_id: string;
      title: string;
      description: string;
      ecosystem: RecommendationEcosystem;
      status: VotingSessionStatus;
      closes_at: Date | null;
      closed_at: Date | null;
      created_at: Date;
    }>(
      `
      SELECT *
      FROM voting_sessions
      WHERE id = $1 AND group_id = $2
      LIMIT 1
      `,
      [votingSessionId, groupId]
    );
    const row = res.rows[0];
    if (!row) return null;

    const hydrated = await this.hydrateVotingSessions(groupId, viewerUserId, [row]);
    return hydrated[0] ?? null;
  }

  public async castVote(
    groupId: string,
    votingSessionId: string,
    userId: string,
    optionId: string
  ): Promise<VotingSessionDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const sessionRes = await client.query<{
        id: string;
        status: VotingSessionStatus;
        closes_at: Date | null;
      }>(
        `
        SELECT id, status, closes_at
        FROM voting_sessions
        WHERE id = $1 AND group_id = $2
        FOR UPDATE
        `,
        [votingSessionId, groupId]
      );

      const session = sessionRes.rows[0];
      if (!session) {
        throw new AppError('Voting session not found.', 404, 'VOTING_SESSION_NOT_FOUND');
      }

      if (session.status === 'OPEN' && session.closes_at && session.closes_at.getTime() <= Date.now()) {
        await client.query(
          `
          UPDATE voting_sessions
          SET status = 'CLOSED', closed_at = COALESCE(closed_at, closes_at)
          WHERE id = $1
          `,
          [votingSessionId]
        );
        await client.query('COMMIT');
        throw new AppError('This voting session is closed.', 400, 'VOTING_SESSION_CLOSED');
      }

      if (session.status === 'CLOSED') {
        throw new AppError('This voting session is closed.', 400, 'VOTING_SESSION_CLOSED');
      }

      const optionRes = await client.query(
        'SELECT 1 FROM voting_options WHERE id = $1 AND voting_session_id = $2',
        [optionId, votingSessionId]
      );
      if ((optionRes.rowCount ?? 0) === 0) {
        throw new AppError(
          'Selected option does not belong to this voting session.',
          400,
          'INVALID_VOTING_OPTION'
        );
      }

      await client.query(
        `
        INSERT INTO voting_votes (voting_session_id, option_id, user_id)
        VALUES ($1, $2, $3)
        `,
        [votingSessionId, optionId, userId]
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      const pgCode = (error as { code?: string }).code;
      if (pgCode === '23505') {
        throw new AppError(
          'You have already voted in this session.',
          409,
          'DUPLICATE_VOTE'
        );
      }
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getVotingSession(groupId, votingSessionId, userId);
    if (!updated) {
      throw new AppError('Voting session not found.', 404, 'VOTING_SESSION_NOT_FOUND');
    }
    return updated;
  }

  public async closeVotingSession(
    groupId: string,
    votingSessionId: string,
    viewerUserId: string
  ): Promise<VotingSessionDto | null> {
    const res = await this.pool.query(
      `
      UPDATE voting_sessions
      SET
        status = 'CLOSED',
        closed_at = COALESCE(
          closed_at,
          CASE WHEN closes_at IS NOT NULL AND closes_at <= now() THEN closes_at ELSE now() END
        )
      WHERE id = $1 AND group_id = $2
      RETURNING id
      `,
      [votingSessionId, groupId]
    );

    if ((res.rowCount ?? 0) === 0) return null;
    return this.getVotingSession(groupId, votingSessionId, viewerUserId);
  }

  // ==========================================
  // Part 4: SquadDine Restaurant Cache, Dining Plans & Shortlists
  // ==========================================

  public async upsertCachedRestaurants(restaurants: RestaurantDto[]): Promise<void> {
    for (const r of restaurants) {
      await this.pool.query(
        `
        INSERT INTO restaurant_cache (
          id,
          provider_id,
          external_id,
          is_demo_data,
          name,
          cuisine,
          location_area,
          price_tier,
          estimated_price_per_person,
          rating,
          payload_json,
          cached_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, now())
        ON CONFLICT (id)
        DO UPDATE SET
          provider_id = EXCLUDED.provider_id,
          external_id = EXCLUDED.external_id,
          is_demo_data = EXCLUDED.is_demo_data,
          name = EXCLUDED.name,
          cuisine = EXCLUDED.cuisine,
          location_area = EXCLUDED.location_area,
          price_tier = EXCLUDED.price_tier,
          estimated_price_per_person = EXCLUDED.estimated_price_per_person,
          rating = EXCLUDED.rating,
          payload_json = EXCLUDED.payload_json,
          cached_at = now()
        `,
        [
          r.id,
          r.providerId,
          r.externalId,
          r.isDemoData,
          r.name,
          r.cuisine,
          r.locationArea,
          r.priceTier,
          r.estimatedPricePerPerson,
          r.rating,
          JSON.stringify(r)
        ]
      );
    }
  }

  public async getCachedRestaurantById(restaurantId: string): Promise<RestaurantDto | null> {
    const res = await this.pool.query<{ payload_json: RestaurantDto }>(
      'SELECT payload_json FROM restaurant_cache WHERE id = $1 LIMIT 1',
      [restaurantId]
    );
    return res.rows[0]?.payload_json ?? null;
  }

  private async hydrateDiningPlans(
    viewerUserId: string,
    rows: Array<{
      id: string;
      group_id: string;
      group_name: string;
      created_by_user_id: string;
      title: string;
      dining_date: Date | string;
      preferred_time: string;
      location_area: string;
      party_size: number;
      max_budget_per_person: string | number;
      effective_budget_cap: string | number;
      max_distance_km: string | number;
      occasion: string;
      additional_requirements: string;
      status: DiningPlanStatus;
      recommendation_session_id: string | null;
      voting_session_id: string | null;
      selected_shortlist_item_id: string | null;
      handoff_status: DiningHandoffStatus;
      handoff_external_url: string | null;
      handoff_opened_at: Date | string | null;
      handoff_notes: string;
      ai_mode: RecommendationGenerationMode | null;
      ai_provider_label: string | null;
      ai_fallback_reason: string | null;
      provider_meta_json: RestaurantProviderMetaDto | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>
  ): Promise<DiningPlanDto[]> {
    if (rows.length === 0) return [];

    const planIds = rows.map((r) => r.id);
    const shortlistRes = await this.pool.query<{
      id: string;
      dining_plan_id: string;
      restaurant_id: string;
      voting_option_id: string | null;
      rank: number;
      restaurant_snapshot: RestaurantDto;
      cost_estimate_json: DiningCostEstimateDto;
      overall_score: string | number;
      fairness_score: string | number;
      budget_score: string | number;
      dietary_score: string | number;
      preference_score: string | number;
      members_satisfied: number;
      total_members: number;
      reasons: string[];
      compromises: string[];
      excluded_allergens: string[];
      hard_constraints_passed: boolean;
      created_at: Date | string;
    }>(
      `
      SELECT *
      FROM dining_shortlist_items
      WHERE dining_plan_id = ANY($1::uuid[])
      ORDER BY rank ASC
      `,
      [planIds]
    );

    const shortlistByPlan = new Map<string, DiningShortlistItemDto[]>();
    for (const s of shortlistRes.rows) {
      const list = shortlistByPlan.get(s.dining_plan_id) ?? [];
      list.push({
        id: s.id,
        diningPlanId: s.dining_plan_id,
        restaurantId: s.restaurant_id,
        votingOptionId: s.voting_option_id,
        rank: s.rank,
        restaurant: s.restaurant_snapshot,
        costEstimate: s.cost_estimate_json,
        overallCompatibilityScore: Number(s.overall_score),
        fairnessScore: Number(s.fairness_score),
        budgetCompatibilityScore: Number(s.budget_score),
        dietaryCompatibilityScore: Number(s.dietary_score),
        preferenceCompatibilityScore: Number(s.preference_score),
        membersSatisfiedCount: s.members_satisfied,
        totalMembersEvaluated: s.total_members,
        reasons: s.reasons ?? [],
        compromises: s.compromises ?? [],
        excludedAllergens: s.excluded_allergens ?? [],
        hardConstraintsPassed: s.hard_constraints_passed,
        createdAt: toIso(s.created_at)
      });
      shortlistByPlan.set(s.dining_plan_id, list);
    }

    const recSessionIds = rows
      .map((r) => r.recommendation_session_id)
      .filter((id): id is string => Boolean(id));
    const summaryByRecId = new Map<string, GroupPreferenceSummaryDto>();
    if (recSessionIds.length > 0) {
      const recRes = await this.pool.query<{
        id: string;
        summary_snapshot: GroupPreferenceSummaryDto;
      }>(
        'SELECT id, summary_snapshot FROM recommendation_sessions WHERE id = ANY($1::uuid[])',
        [recSessionIds]
      );
      for (const r of recRes.rows) {
        summaryByRecId.set(r.id, r.summary_snapshot);
      }
    }

    const groupIds = Array.from(new Set(rows.map((r) => r.group_id)));
    const summaryByGroupId = new Map<string, GroupPreferenceSummaryDto>();
    if (groupIds.length > 0) {
      const sumRes = await this.pool.query<{
        group_id: string;
        summary_json: GroupPreferenceSummaryDto;
      }>(
        'SELECT group_id, summary_json FROM group_preference_summaries WHERE group_id = ANY($1::uuid[])',
        [groupIds]
      );
      for (const s of sumRes.rows) {
        summaryByGroupId.set(s.group_id, s.summary_json);
      }
    }

    const linkedOrderByPlanId = new Map<string, string>();
    const linkedOrdersRes = await this.pool.query<{
      id: string;
      dining_plan_id: string;
    }>(
      `
      SELECT id, dining_plan_id
      FROM group_orders
      WHERE dining_plan_id = ANY($1::uuid[]) AND status <> 'CANCELLED'
      ORDER BY created_at DESC
      `,
      [planIds]
    );
    for (const lo of linkedOrdersRes.rows) {
      if (!linkedOrderByPlanId.has(lo.dining_plan_id)) {
        linkedOrderByPlanId.set(lo.dining_plan_id, lo.id);
      }
    }

    const results: DiningPlanDto[] = [];
    for (const row of rows) {
      const shortlist = shortlistByPlan.get(row.id) ?? [];
      const votingSession = row.voting_session_id
        ? await this.getVotingSession(row.group_id, row.voting_session_id, viewerUserId)
        : null;

      const derived = deriveDiningVotingState({
        shortlist,
        votingSession,
        selectedShortlistItemId: row.selected_shortlist_item_id,
        status: row.status
      });

      const diningDate =
        row.dining_date instanceof Date
          ? row.dining_date.toISOString().slice(0, 10)
          : String(row.dining_date).slice(0, 10);

      const preferenceSummary =
        (row.recommendation_session_id
          ? summaryByRecId.get(row.recommendation_session_id)
          : undefined) ??
        summaryByGroupId.get(row.group_id) ??
        null;

      results.push({
        id: row.id,
        groupId: row.group_id,
        groupName: row.group_name,
        createdByUserId: row.created_by_user_id,
        title: row.title,
        diningDate,
        preferredTime: row.preferred_time,
        locationArea: row.location_area,
        partySize: row.party_size,
        maxBudgetPerPerson: Number(row.max_budget_per_person),
        effectiveBudgetCapPerPerson: Number(row.effective_budget_cap),
        maxDistanceKm: Number(row.max_distance_km),
        occasion: row.occasion,
        additionalRequirements: row.additional_requirements,
        status: derived.status,
        recommendationSessionId: row.recommendation_session_id,
        votingSessionId: row.voting_session_id,
        votingSession,
        votingOutcome: derived.votingOutcome,
        tiedShortlistItemIds: derived.tiedShortlistItemIds,
        selectedShortlistItemId: derived.selectedShortlistItemId,
        selectedItem: derived.selectedItem,
        linkedOrderId: linkedOrderByPlanId.get(row.id) ?? null,
        handoffStatus: row.handoff_status,
        handoffExternalUrl: row.handoff_external_url,
        handoffOpenedAt: row.handoff_opened_at ? toIso(row.handoff_opened_at) : null,
        handoffNotes: row.handoff_notes,
        shortlist,
        preferenceSummary,
        aiMode: row.ai_mode,
        aiProviderLabel: row.ai_provider_label,
        aiFallbackReason: row.ai_fallback_reason,
        providerMeta: row.provider_meta_json,
        createdAt: toIso(row.created_at),
        updatedAt: toIso(row.updated_at)
      });
    }

    return results;
  }

  public async createDiningPlan(input: CreateDiningPlanInput): Promise<DiningPlanDto> {
    const res = await this.pool.query<{ id: string }>(
      `
      INSERT INTO dining_plans (
        group_id,
        created_by_user_id,
        title,
        dining_date,
        preferred_time,
        location_area,
        party_size,
        max_budget_per_person,
        effective_budget_cap,
        max_distance_km,
        occasion,
        additional_requirements
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING id
      `,
      [
        input.groupId,
        input.createdByUserId,
        input.title,
        input.diningDate,
        input.preferredTime,
        input.locationArea,
        input.partySize,
        input.maxBudgetPerPerson,
        input.effectiveBudgetCapPerPerson,
        input.maxDistanceKm,
        input.occasion,
        input.additionalRequirements
      ]
    );
    const created = await this.getDiningPlan(
      input.groupId,
      res.rows[0].id,
      input.createdByUserId
    );
    if (!created) {
      throw new AppError('Failed to load created dining plan.', 500, 'DINING_PLAN_LOAD_FAILED');
    }
    return created;
  }

  public async listDiningPlansForGroup(
    groupId: string,
    viewerUserId: string
  ): Promise<DiningPlanDto[]> {
    const res = await this.pool.query(
      `
      SELECT dp.*, g.name AS group_name
      FROM dining_plans dp
      INNER JOIN groups g ON g.id = dp.group_id
      WHERE dp.group_id = $1
      ORDER BY dp.created_at DESC
      LIMIT 30
      `,
      [groupId]
    );
    return this.hydrateDiningPlans(viewerUserId, res.rows);
  }

  public async listDiningPlansForUser(userId: string): Promise<DiningPlanDto[]> {
    const res = await this.pool.query(
      `
      SELECT dp.*, g.name AS group_name
      FROM dining_plans dp
      INNER JOIN groups g ON g.id = dp.group_id
      INNER JOIN group_memberships gm ON gm.group_id = dp.group_id AND gm.user_id = $1
      ORDER BY dp.created_at DESC
      LIMIT 30
      `,
      [userId]
    );
    return this.hydrateDiningPlans(userId, res.rows);
  }

  public async getDiningPlan(
    groupId: string,
    planId: string,
    viewerUserId: string
  ): Promise<DiningPlanDto | null> {
    const res = await this.pool.query(
      `
      SELECT dp.*, g.name AS group_name
      FROM dining_plans dp
      INNER JOIN groups g ON g.id = dp.group_id
      WHERE dp.id = $1 AND dp.group_id = $2
      LIMIT 1
      `,
      [planId, groupId]
    );
    if (res.rows.length === 0) return null;
    const hydrated = await this.hydrateDiningPlans(viewerUserId, res.rows);
    return hydrated[0] ?? null;
  }

  public async updateDiningPlan(
    groupId: string,
    planId: string,
    input: UpdateDiningPlanPayload,
    viewerUserId: string
  ): Promise<DiningPlanDto | null> {
    const fields: string[] = [];
    const values: unknown[] = [planId, groupId];
    let idx = 3;

    if (input.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(input.title);
    }
    if (input.diningDate !== undefined) {
      fields.push(`dining_date = $${idx++}`);
      values.push(input.diningDate);
    }
    if (input.preferredTime !== undefined) {
      fields.push(`preferred_time = $${idx++}`);
      values.push(input.preferredTime);
    }
    if (input.locationArea !== undefined) {
      fields.push(`location_area = $${idx++}`);
      values.push(input.locationArea);
    }
    if (input.partySize !== undefined) {
      fields.push(`party_size = $${idx++}`);
      values.push(input.partySize);
    }
    if (input.maxBudgetPerPerson !== undefined) {
      fields.push(`max_budget_per_person = $${idx++}`);
      values.push(input.maxBudgetPerPerson);
    }
    if (input.maxDistanceKm !== undefined) {
      fields.push(`max_distance_km = $${idx++}`);
      values.push(input.maxDistanceKm);
    }
    if (input.occasion !== undefined) {
      fields.push(`occasion = $${idx++}`);
      values.push(input.occasion);
    }
    if (input.additionalRequirements !== undefined) {
      fields.push(`additional_requirements = $${idx++}`);
      values.push(input.additionalRequirements);
    }

    if (fields.length > 0) {
      fields.push('updated_at = now()');
      const res = await this.pool.query(
        `UPDATE dining_plans SET ${fields.join(', ')} WHERE id = $1 AND group_id = $2 RETURNING id`,
        values
      );
      if ((res.rowCount ?? 0) === 0) return null;
    }

    return this.getDiningPlan(groupId, planId, viewerUserId);
  }

  public async saveDiningShortlist(input: SaveDiningShortlistInput): Promise<DiningPlanDto | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const updateRes = await client.query(
        `
        UPDATE dining_plans
        SET
          recommendation_session_id = $3,
          effective_budget_cap = $4,
          ai_mode = $5,
          ai_provider_label = $6,
          ai_fallback_reason = $7,
          provider_meta_json = $8::jsonb,
          voting_session_id = NULL,
          selected_shortlist_item_id = NULL,
          handoff_status = 'NOT_STARTED',
          handoff_external_url = NULL,
          handoff_opened_at = NULL,
          handoff_notes = '',
          status = $9,
          updated_at = now()
        WHERE id = $1 AND group_id = $2
        RETURNING id
        `,
        [
          input.planId,
          input.groupId,
          input.recommendationSessionId,
          input.effectiveBudgetCapPerPerson,
          input.aiMode,
          input.aiProviderLabel,
          input.aiFallbackReason,
          JSON.stringify(input.providerMeta),
          input.items.length > 0 ? 'SHORTLISTED' : 'DRAFT'
        ]
      );

      if ((updateRes.rowCount ?? 0) === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      await client.query('DELETE FROM dining_shortlist_items WHERE dining_plan_id = $1', [
        input.planId
      ]);

      for (const item of input.items) {
        await client.query(
          `
          INSERT INTO dining_shortlist_items (
            dining_plan_id,
            restaurant_id,
            rank,
            restaurant_snapshot,
            cost_estimate_json,
            overall_score,
            fairness_score,
            budget_score,
            dietary_score,
            preference_score,
            members_satisfied,
            total_members,
            reasons,
            compromises,
            excluded_allergens,
            hard_constraints_passed
          )
          VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
          `,
          [
            input.planId,
            item.restaurantId,
            item.rank,
            JSON.stringify(item.restaurant),
            JSON.stringify(item.costEstimate),
            item.overallCompatibilityScore,
            item.fairnessScore,
            item.budgetCompatibilityScore,
            item.dietaryCompatibilityScore,
            item.preferenceCompatibilityScore,
            item.membersSatisfiedCount,
            item.totalMembersEvaluated,
            item.reasons,
            item.compromises,
            item.excludedAllergens,
            item.hardConstraintsPassed
          ]
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    return this.getDiningPlan(input.groupId, input.planId, input.viewerUserId);
  }

  public async linkDiningVotingSession(
    input: LinkDiningVotingSessionInput
  ): Promise<DiningPlanDto | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const updatePlan = await client.query(
        `
        UPDATE dining_plans
        SET
          voting_session_id = $3,
          selected_shortlist_item_id = NULL,
          status = 'VOTING',
          updated_at = now()
        WHERE id = $1 AND group_id = $2
        RETURNING id
        `,
        [input.planId, input.groupId, input.votingSessionId]
      );

      if ((updatePlan.rowCount ?? 0) === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      await client.query(
        'UPDATE dining_shortlist_items SET voting_option_id = NULL WHERE dining_plan_id = $1',
        [input.planId]
      );

      for (const link of input.optionLinks) {
        await client.query(
          `
          UPDATE dining_shortlist_items
          SET voting_option_id = $3
          WHERE id = $1 AND dining_plan_id = $2
          `,
          [link.shortlistItemId, input.planId, link.votingOptionId]
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    return this.getDiningPlan(input.groupId, input.planId, input.viewerUserId);
  }

  public async selectDiningPlanWinner(
    groupId: string,
    planId: string,
    shortlistItemId: string,
    viewerUserId: string
  ): Promise<DiningPlanDto | null> {
    const checkItem = await this.pool.query(
      'SELECT 1 FROM dining_shortlist_items WHERE id = $1 AND dining_plan_id = $2',
      [shortlistItemId, planId]
    );
    if ((checkItem.rowCount ?? 0) === 0) {
      throw new AppError(
        'Selected restaurant is not part of this dining plan shortlist.',
        400,
        'INVALID_SHORTLIST_SELECTION'
      );
    }

    const res = await this.pool.query(
      `
      UPDATE dining_plans
      SET
        selected_shortlist_item_id = $3,
        status = 'RESTAURANT_SELECTED',
        updated_at = now()
      WHERE id = $1 AND group_id = $2
      RETURNING id
      `,
      [planId, groupId, shortlistItemId]
    );
    if ((res.rowCount ?? 0) === 0) return null;

    return this.getDiningPlan(groupId, planId, viewerUserId);
  }

  public async recordDiningPlanHandoff(
    input: RecordDiningHandoffInput
  ): Promise<DiningPlanDto | null> {
    const res = await this.pool.query(
      `
      UPDATE dining_plans
      SET
        handoff_status = $3,
        handoff_external_url = $4,
        handoff_opened_at = now(),
        handoff_notes = $5,
        status = 'HANDOFF_INITIATED',
        updated_at = now()
      WHERE id = $1 AND group_id = $2
      RETURNING id
      `,
      [
        input.planId,
        input.groupId,
        input.handoffStatus,
        input.externalUrl,
        input.notes
      ]
    );
    if ((res.rowCount ?? 0) === 0) return null;

    return this.getDiningPlan(input.groupId, input.planId, input.viewerUserId);
  }

  // ==========================================
  // Part 5: SquadOrder Menus, Group Orders, Carts, Costs & Tracking
  // ==========================================

  public async upsertRestaurantMenu(
    restaurantId: string,
    categories: MenuCategoryDto[]
  ): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const cat of categories) {
        await client.query(
          `
          INSERT INTO restaurant_menu_categories (id, restaurant_id, name, description, sort_order)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (id)
          DO UPDATE SET
            restaurant_id = EXCLUDED.restaurant_id,
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            sort_order = EXCLUDED.sort_order
          `,
          [cat.id, restaurantId, cat.name, cat.description, cat.sortOrder]
        );

        for (const item of cat.items) {
          await client.query(
            `
            INSERT INTO restaurant_menu_items (
              id, restaurant_id, category_id, name, description, price, image_url,
              is_vegetarian, is_vegan, dietary_labels, allergens, is_available, is_demo_data, sort_order
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            ON CONFLICT (id)
            DO UPDATE SET
              name = EXCLUDED.name,
              description = EXCLUDED.description,
              price = EXCLUDED.price,
              image_url = EXCLUDED.image_url,
              is_vegetarian = EXCLUDED.is_vegetarian,
              is_vegan = EXCLUDED.is_vegan,
              dietary_labels = EXCLUDED.dietary_labels,
              allergens = EXCLUDED.allergens,
              is_available = EXCLUDED.is_available,
              is_demo_data = EXCLUDED.is_demo_data,
              sort_order = EXCLUDED.sort_order
            `,
            [
              item.id,
              restaurantId,
              cat.id,
              item.name,
              item.description,
              item.price,
              item.imageUrl,
              item.isVegetarian,
              item.isVegan,
              item.dietaryLabels,
              item.allergens,
              item.isAvailable,
              item.isDemoData,
              item.sortOrder
            ]
          );

          for (const cust of item.customizations) {
            await client.query(
              `
              INSERT INTO menu_item_customizations (
                id, menu_item_id, group_name, option_name, price_delta,
                is_required, max_selections, is_available
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
              ON CONFLICT (id)
              DO UPDATE SET
                group_name = EXCLUDED.group_name,
                option_name = EXCLUDED.option_name,
                price_delta = EXCLUDED.price_delta,
                is_required = EXCLUDED.is_required,
                max_selections = EXCLUDED.max_selections,
                is_available = EXCLUDED.is_available
              `,
              [
                cust.id,
                item.id,
                cust.groupName,
                cust.optionName,
                cust.priceDelta,
                cust.isRequired,
                cust.maxSelections,
                cust.isAvailable
              ]
            );
          }
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async recomputeAndSaveOrderCostTx(
    client: pg.PoolClient,
    orderId: string,
    restaurant: RestaurantDto,
    fulfillmentType: OrderFulfillmentType
  ): Promise<OrderCostBreakdownDto> {
    const partTotalsRes = await client.query<{
      participant_id: string;
      subtotal: string | number;
    }>(
      `
      SELECT
        op.id AS participant_id,
        COALESCE(SUM((oci.unit_price + oci.customization_total) * oci.quantity), 0) AS subtotal
      FROM order_participants op
      LEFT JOIN order_cart_items oci ON oci.participant_id = op.id
      WHERE op.order_id = $1
      GROUP BY op.id
      `,
      [orderId]
    );

    const participantSubtotals = partTotalsRes.rows.map((r) => Number(r.subtotal));
    const breakdown = calculateOrderCostBreakdown({
      orderId,
      restaurant,
      fulfillmentType,
      participantSubtotals
    });

    await client.query(
      `
      INSERT INTO order_cost_breakdowns (
        order_id, currency, item_subtotal, estimated_tax, estimated_delivery_fee,
        packaging_fee, discount_amount, final_estimated_total, participant_count,
        is_estimate, is_demo_estimate, assumptions, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now())
      ON CONFLICT (order_id)
      DO UPDATE SET
        item_subtotal = EXCLUDED.item_subtotal,
        estimated_tax = EXCLUDED.estimated_tax,
        estimated_delivery_fee = EXCLUDED.estimated_delivery_fee,
        packaging_fee = EXCLUDED.packaging_fee,
        discount_amount = EXCLUDED.discount_amount,
        final_estimated_total = EXCLUDED.final_estimated_total,
        participant_count = EXCLUDED.participant_count,
        is_estimate = EXCLUDED.is_estimate,
        is_demo_estimate = EXCLUDED.is_demo_estimate,
        assumptions = EXCLUDED.assumptions,
        updated_at = now()
      `,
      [
        orderId,
        breakdown.currency,
        breakdown.itemSubtotal,
        breakdown.estimatedTax,
        breakdown.estimatedDeliveryFee,
        breakdown.packagingFee,
        breakdown.discountAmount,
        breakdown.finalEstimatedTotal,
        breakdown.participantCount,
        breakdown.isEstimate,
        breakdown.isDemoEstimate,
        breakdown.assumptions
      ]
    );

    return breakdown;
  }

  private async hydrateGroupOrders(
    rows: Array<{
      id: string;
      group_id: string;
      group_name: string;
      dining_plan_id: string | null;
      created_by_user_id: string;
      restaurant_id: string;
      restaurant_snapshot: RestaurantDto;
      title: string;
      order_deadline: Date | string;
      fulfillment_type: OrderFulfillmentType;
      delivery_address: string;
      max_individual_budget: string | number | null;
      instructions: string;
      status: GroupOrderStatus;
      locked_at: Date | string | null;
      placed_at: Date | string | null;
      completed_at: Date | string | null;
      cancelled_at: Date | string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>
  ): Promise<GroupOrderDto[]> {
    if (rows.length === 0) return [];
    const orderIds = rows.map((r) => r.id);

    const participantsRes = await this.pool.query<{
      id: string;
      order_id: string;
      user_id: string;
      joined_at: Date | string;
      budget_limit: string | number | null;
      is_ready: boolean;
      notes: string;
      full_name: string;
      avatar_url: string | null;
      food_budget: string | number | null;
      group_role: GroupRole | null;
    }>(
      `
      SELECT
        op.id, op.order_id, op.user_id, op.joined_at, op.budget_limit, op.is_ready, op.notes,
        p.full_name, p.avatar_url, p.food_budget,
        gm.role AS group_role
      FROM order_participants op
      INNER JOIN user_profiles p ON p.user_id = op.user_id
      INNER JOIN group_orders go ON go.id = op.order_id
      LEFT JOIN group_memberships gm ON gm.group_id = go.group_id AND gm.user_id = op.user_id
      WHERE op.order_id = ANY($1::uuid[])
      ORDER BY op.joined_at ASC
      `,
      [orderIds]
    );

    const cartItemsRes = await this.pool.query<{
      id: string;
      order_id: string;
      participant_id: string;
      user_id: string;
      full_name: string;
      menu_item_id: string;
      item_name: string;
      unit_price: string | number;
      customization_total: string | number;
      quantity: number;
      special_instructions: string;
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `
      SELECT
        oci.*, p.full_name
      FROM order_cart_items oci
      INNER JOIN user_profiles p ON p.user_id = oci.user_id
      WHERE oci.order_id = ANY($1::uuid[])
      ORDER BY oci.created_at ASC
      `,
      [orderIds]
    );

    const cartItemIds = cartItemsRes.rows.map((c) => c.id);
    const custMap = new Map<string, CartItemCustomizationSelectionDto[]>();
    if (cartItemIds.length > 0) {
      const custRes = await this.pool.query<{
        id: string;
        cart_item_id: string;
        customization_id: string;
        group_name: string;
        option_name: string;
        price_delta: string | number;
      }>(
        'SELECT * FROM order_cart_item_customizations WHERE cart_item_id = ANY($1::uuid[])',
        [cartItemIds]
      );
      for (const c of custRes.rows) {
        const list = custMap.get(c.cart_item_id) ?? [];
        list.push({
          id: c.id,
          customizationId: c.customization_id,
          groupName: c.group_name,
          optionName: c.option_name,
          priceDelta: Number(c.price_delta)
        });
        custMap.set(c.cart_item_id, list);
      }
    }

    const costRes = await this.pool.query<{
      order_id: string;
      currency: 'USD';
      item_subtotal: string | number;
      estimated_tax: string | number;
      estimated_delivery_fee: string | number;
      packaging_fee: string | number;
      discount_amount: string | number;
      final_estimated_total: string | number;
      participant_count: number;
      is_estimate: boolean;
      is_demo_estimate: boolean;
      assumptions: string[];
      updated_at: Date | string;
    }>(
      'SELECT * FROM order_cost_breakdowns WHERE order_id = ANY($1::uuid[])',
      [orderIds]
    );
    const costMap = new Map<string, OrderCostBreakdownDto>();
    for (const row of costRes.rows) {
      costMap.set(row.order_id, {
        orderId: row.order_id,
        currency: row.currency,
        itemSubtotal: Number(row.item_subtotal),
        estimatedTax: Number(row.estimated_tax),
        estimatedDeliveryFee: Number(row.estimated_delivery_fee),
        packagingFee: Number(row.packaging_fee),
        discountAmount: Number(row.discount_amount),
        finalEstimatedTotal: Number(row.final_estimated_total),
        participantCount: row.participant_count,
        isEstimate: true,
        isDemoEstimate: row.is_demo_estimate,
        assumptions: row.assumptions ?? [],
        updatedAt: toIso(row.updated_at)
      });
    }

    const historyRes = await this.pool.query<{
      id: string;
      order_id: string;
      from_status: GroupOrderStatus | null;
      to_status: GroupOrderStatus;
      changed_by_user_id: string;
      changed_by_name: string;
      reason: string;
      created_at: Date | string;
    }>(
      `
      SELECT osh.*, p.full_name AS changed_by_name
      FROM order_status_history osh
      INNER JOIN user_profiles p ON p.user_id = osh.changed_by_user_id
      WHERE osh.order_id = ANY($1::uuid[])
      ORDER BY osh.created_at ASC
      `,
      [orderIds]
    );
    const historyMap = new Map<string, OrderStatusHistoryDto[]>();
    for (const h of historyRes.rows) {
      const list = historyMap.get(h.order_id) ?? [];
      list.push({
        id: h.id,
        orderId: h.order_id,
        fromStatus: h.from_status,
        toStatus: h.to_status,
        changedByUserId: h.changed_by_user_id,
        changedByName: h.changed_by_name,
        reason: h.reason,
        createdAt: toIso(h.created_at)
      });
      historyMap.set(h.order_id, list);
    }

    const trackingRes = await this.pool.query<{
      id: string;
      order_id: string;
      stage: DeliveryTrackingStage;
      title: string;
      description: string;
      is_demo_tracking: boolean;
      provider_tracking_ref: string | null;
      occurred_at: Date | string;
    }>(
      `
      SELECT *
      FROM delivery_tracking_events
      WHERE order_id = ANY($1::uuid[])
      ORDER BY occurred_at ASC
      `,
      [orderIds]
    );
    const trackingMap = new Map<string, DeliveryTrackingEventDto[]>();
    for (const t of trackingRes.rows) {
      const list = trackingMap.get(t.order_id) ?? [];
      list.push({
        id: t.id,
        orderId: t.order_id,
        stage: t.stage,
        title: t.title,
        description: t.description,
        isDemoTracking: t.is_demo_tracking,
        providerTrackingRef: t.provider_tracking_ref,
        occurredAt: toIso(t.occurred_at)
      });
      trackingMap.set(t.order_id, list);
    }

    const itemsByParticipant = new Map<string, OrderCartItemDto[]>();
    for (const ci of cartItemsRes.rows) {
      const unitPrice = Number(ci.unit_price);
      const customizationTotal = Number(ci.customization_total);
      const lineTotal = Math.round((unitPrice + customizationTotal) * ci.quantity * 100) / 100;
      const list = itemsByParticipant.get(ci.participant_id) ?? [];
      list.push({
        id: ci.id,
        orderId: ci.order_id,
        participantId: ci.participant_id,
        userId: ci.user_id,
        userName: ci.full_name,
        menuItemId: ci.menu_item_id,
        itemName: ci.item_name,
        unitPrice,
        customizationTotal,
        lineTotal,
        quantity: ci.quantity,
        specialInstructions: ci.special_instructions,
        customizations: custMap.get(ci.id) ?? [],
        createdAt: toIso(ci.created_at),
        updatedAt: toIso(ci.updated_at)
      });
      itemsByParticipant.set(ci.participant_id, list);
    }

    const participantsByOrder = new Map<string, OrderParticipantSummaryDto[]>();
    for (const p of participantsRes.rows) {
      const items = itemsByParticipant.get(p.id) ?? [];
      const individualSubtotal =
        Math.round(items.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
      const orderRow = rows.find((r) => r.id === p.order_id);
      const orderMax = toNumberOrNull(orderRow?.max_individual_budget ?? null);
      const effectiveBudget = resolveParticipantEffectiveBudgetUsd({
        orderMaxIndividualBudget: orderMax,
        participantBudgetLimit: toNumberOrNull(p.budget_limit),
        profileFoodBudget: toNumberOrNull(p.food_budget)
      });
      const budgetUtilizationPercent =
        effectiveBudget !== null && effectiveBudget > 0
          ? Math.round((toCents(individualSubtotal) / toCents(effectiveBudget)) * 100)
          : null;

      const list = participantsByOrder.get(p.order_id) ?? [];
      list.push({
        id: p.id,
        orderId: p.order_id,
        userId: p.user_id,
        fullName: p.full_name,
        avatarUrl: p.avatar_url,
        role: p.group_role ?? 'MEMBER',
        joinedAt: toIso(p.joined_at),
        budgetLimit: effectiveBudget,
        isReady: p.is_ready,
        notes: p.notes,
        items,
        individualSubtotal,
        budgetUtilizationPercent,
        isOverBudget:
          effectiveBudget !== null && toCents(individualSubtotal) > toCents(effectiveBudget)
      });
      participantsByOrder.set(p.order_id, list);
    }

    return rows.map((row) => {
      const participants = participantsByOrder.get(row.id) ?? [];
      const costBreakdown =
        costMap.get(row.id) ??
        calculateOrderCostBreakdown({
          orderId: row.id,
          restaurant: row.restaurant_snapshot,
          fulfillmentType: row.fulfillment_type,
          participantSubtotals: participants.map((p) => p.individualSubtotal)
        });
      const deadlineIso = toIso(row.order_deadline);

      return {
        id: row.id,
        groupId: row.group_id,
        groupName: row.group_name,
        diningPlanId: row.dining_plan_id ?? null,
        createdByUserId: row.created_by_user_id,
        restaurantId: row.restaurant_id,
        restaurant: row.restaurant_snapshot,
        title: row.title,
        orderDeadline: deadlineIso,
        isDeadlinePassed: new Date(deadlineIso).getTime() <= Date.now(),
        fulfillmentType: row.fulfillment_type,
        deliveryAddress: row.delivery_address,
        maxIndividualBudget: toNumberOrNull(row.max_individual_budget),
        instructions: row.instructions,
        status: row.status,
        lockedAt: row.locked_at ? toIso(row.locked_at) : null,
        placedAt: row.placed_at ? toIso(row.placed_at) : null,
        completedAt: row.completed_at ? toIso(row.completed_at) : null,
        cancelledAt: row.cancelled_at ? toIso(row.cancelled_at) : null,
        participants,
        costBreakdown,
        statusHistory: historyMap.get(row.id) ?? [],
        trackingEvents: trackingMap.get(row.id) ?? [],
        createdAt: toIso(row.created_at),
        updatedAt: toIso(row.updated_at)
      };
    });
  }

  public async createGroupOrder(input: CreateGroupOrderInput): Promise<GroupOrderDto> {
    const client = await this.pool.connect();
    let orderId = '';
    try {
      await client.query('BEGIN');

      if (input.diningPlanId) {
        const planRes = await client.query<{ id: string }>(
          'SELECT id FROM dining_plans WHERE id = $1 AND group_id = $2 FOR UPDATE',
          [input.diningPlanId, input.groupId]
        );
        if (planRes.rows.length === 0) {
          throw new AppError('Dining plan not found.', 404, 'DINING_PLAN_NOT_FOUND');
        }
        const dupOrderRes = await client.query<{ id: string }>(
          `
          SELECT id
          FROM group_orders
          WHERE dining_plan_id = $1 AND status <> 'CANCELLED'
          LIMIT 1
          `,
          [input.diningPlanId]
        );
        if (dupOrderRes.rows.length > 0) {
          throw new AppError(
            'A group order has already been created for this dining plan.',
            409,
            'DINING_PLAN_ORDER_ALREADY_EXISTS'
          );
        }
      }

      const initialStatus: GroupOrderStatus = input.openImmediately ? 'OPEN' : 'DRAFT';
      const orderRes = await client.query<{ id: string }>(
        `
        INSERT INTO group_orders (
          group_id, dining_plan_id, created_by_user_id, restaurant_id, restaurant_snapshot, title,
          order_deadline, fulfillment_type, delivery_address, max_individual_budget,
          instructions, status
        )
        VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id
        `,
        [
          input.groupId,
          input.diningPlanId ?? null,
          input.createdByUserId,
          input.restaurantId,
          JSON.stringify(input.restaurant),
          input.title,
          input.orderDeadline,
          input.fulfillmentType,
          input.deliveryAddress,
          input.maxIndividualBudget,
          input.instructions,
          initialStatus
        ]
      );
      orderId = orderRes.rows[0].id;

      await client.query(
        `
        INSERT INTO order_participants (order_id, user_id, budget_limit)
        VALUES ($1, $2, $3)
        `,
        [orderId, input.createdByUserId, input.maxIndividualBudget]
      );

      await client.query(
        `
        INSERT INTO order_status_history (order_id, from_status, to_status, changed_by_user_id, reason)
        VALUES ($1, NULL, 'DRAFT', $2, 'Group order created')
        `,
        [orderId, input.createdByUserId]
      );

      if (input.openImmediately) {
        await client.query(
          `
          INSERT INTO order_status_history (order_id, from_status, to_status, changed_by_user_id, reason)
          VALUES ($1, 'DRAFT', 'OPEN', $2, 'Opened immediately for member participation')
          `,
          [orderId, input.createdByUserId]
        );
      }

      await this.recomputeAndSaveOrderCostTx(
        client,
        orderId,
        input.restaurant,
        input.fulfillmentType
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const created = await this.getGroupOrder(orderId);
    if (!created) {
      throw new AppError('Failed to load created group order.', 500, 'ORDER_LOAD_FAILED');
    }
    return created;
  }

  public async listGroupOrdersForUser(userId: string): Promise<GroupOrderDto[]> {
    const res = await this.pool.query(
      `
      SELECT go.*, g.name AS group_name
      FROM group_orders go
      INNER JOIN groups g ON g.id = go.group_id
      INNER JOIN group_memberships gm ON gm.group_id = go.group_id AND gm.user_id = $1
      ORDER BY go.created_at DESC
      LIMIT 40
      `,
      [userId]
    );
    return this.hydrateGroupOrders(res.rows);
  }

  public async listGroupOrdersForGroup(groupId: string): Promise<GroupOrderDto[]> {
    const res = await this.pool.query(
      `
      SELECT go.*, g.name AS group_name
      FROM group_orders go
      INNER JOIN groups g ON g.id = go.group_id
      WHERE go.group_id = $1
      ORDER BY go.created_at DESC
      LIMIT 40
      `,
      [groupId]
    );
    return this.hydrateGroupOrders(res.rows);
  }

  public async getGroupOrder(orderId: string): Promise<GroupOrderDto | null> {
    const res = await this.pool.query(
      `
      SELECT go.*, g.name AS group_name
      FROM group_orders go
      INNER JOIN groups g ON g.id = go.group_id
      WHERE go.id = $1
      LIMIT 1
      `,
      [orderId]
    );
    if (res.rows.length === 0) return null;
    const hydrated = await this.hydrateGroupOrders(res.rows);
    return hydrated[0] ?? null;
  }

  public async updateGroupOrder(
    orderId: string,
    input: UpdateGroupOrderPayload
  ): Promise<GroupOrderDto | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existingRes = await client.query<{
        status: GroupOrderStatus;
        restaurant_snapshot: RestaurantDto;
        fulfillment_type: OrderFulfillmentType;
      }>(
        `
        SELECT status, restaurant_snapshot, fulfillment_type
        FROM group_orders
        WHERE id = $1
        FOR UPDATE
        `,
        [orderId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        await client.query('ROLLBACK');
        return null;
      }

      if (existing.status !== 'DRAFT' && existing.status !== 'OPEN') {
        throw new AppError(
          `Cannot update order details while status is ${existing.status}.`,
          409,
          'ORDER_NOT_EDITABLE'
        );
      }

      const fields: string[] = [];
      const values: unknown[] = [orderId];
      let idx = 2;
      if (input.title !== undefined) {
        fields.push(`title = $${idx++}`);
        values.push(input.title);
      }
      if (input.orderDeadline !== undefined) {
        fields.push(`order_deadline = $${idx++}`);
        values.push(input.orderDeadline);
      }
      if (input.fulfillmentType !== undefined) {
        fields.push(`fulfillment_type = $${idx++}`);
        values.push(input.fulfillmentType);
      }
      if (input.deliveryAddress !== undefined) {
        fields.push(`delivery_address = $${idx++}`);
        values.push(input.deliveryAddress);
      }
      if (input.maxIndividualBudget !== undefined) {
        fields.push(`max_individual_budget = $${idx++}`);
        values.push(input.maxIndividualBudget);
      }
      if (input.instructions !== undefined) {
        fields.push(`instructions = $${idx++}`);
        values.push(input.instructions);
      }

      if (fields.length > 0) {
        fields.push('updated_at = now()');
        await client.query(
          `UPDATE group_orders SET ${fields.join(', ')} WHERE id = $1`,
          values
        );
      }

      await this.recomputeAndSaveOrderCostTx(
        client,
        orderId,
        existing.restaurant_snapshot,
        input.fulfillmentType ?? existing.fulfillment_type
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    return this.getGroupOrder(orderId);
  }

  public async joinGroupOrder(
    orderId: string,
    userId: string,
    budgetLimit: number | null
  ): Promise<GroupOrderDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const orderRes = await client.query<{
        status: GroupOrderStatus;
        order_deadline: Date;
      }>(
        'SELECT status, order_deadline FROM group_orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      const order = orderRes.rows[0];
      if (!order) {
        throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'OPEN') {
        throw new AppError(
          `Cannot join order because its status is ${order.status}.`,
          409,
          'ORDER_NOT_OPEN'
        );
      }
      if (order.order_deadline.getTime() <= Date.now()) {
        throw new AppError('The ordering deadline has passed.', 409, 'ORDER_DEADLINE_PASSED');
      }

      await client.query(
        `
        INSERT INTO order_participants (order_id, user_id, budget_limit)
        VALUES ($1, $2, $3)
        `,
        [orderId, userId, budgetLimit]
      );

      await client.query('UPDATE group_orders SET updated_at = now() WHERE id = $1', [orderId]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      const pgCode = (error as { code?: string }).code;
      if (pgCode === '23505') {
        throw new AppError(
          'You are already participating in this group order.',
          409,
          'ALREADY_PARTICIPATING'
        );
      }
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getGroupOrder(orderId);
    if (!updated) throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    return updated;
  }

  public async transitionGroupOrderStatus(
    input: TransitionGroupOrderStatusInput
  ): Promise<GroupOrderDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const orderRes = await client.query<{
        status: GroupOrderStatus;
        order_deadline: Date;
      }>(
        'SELECT status, order_deadline FROM group_orders WHERE id = $1 FOR UPDATE',
        [input.orderId]
      );
      const order = orderRes.rows[0];
      if (!order) {
        throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
      }

      const allowed = VALID_ORDER_TRANSITIONS[order.status];
      if (!allowed.includes(input.toStatus)) {
        throw new AppError(
          `Cannot transition order from ${order.status} to ${input.toStatus}.`,
          409,
          'INVALID_ORDER_TRANSITION'
        );
      }

      if (input.toStatus === 'OPEN' && order.order_deadline.getTime() <= Date.now()) {
        throw new AppError(
          'Cannot open an order whose deadline is already in the past.',
          400,
          'ORDER_DEADLINE_IN_PAST'
        );
      }

      if (input.toStatus === 'PLACED') {
        const cartCountRes = await client.query<{ cnt: string }>(
          'SELECT count(*)::text AS cnt FROM order_cart_items WHERE order_id = $1',
          [input.orderId]
        );
        if (Number(cartCountRes.rows[0]?.cnt ?? 0) === 0) {
          throw new AppError(
            'Cannot place an order with an empty group cart.',
            400,
            'EMPTY_GROUP_CART'
          );
        }
      }

      if (input.validateBeforeCommit) {
        await input.validateBeforeCommit();
      }

      const timestampCol =
        input.toStatus === 'LOCKED'
          ? ', locked_at = now()'
          : input.toStatus === 'PLACED'
            ? ', placed_at = now()'
            : input.toStatus === 'COMPLETED'
              ? ', completed_at = now()'
              : input.toStatus === 'CANCELLED'
                ? ', cancelled_at = now()'
                : '';

      await client.query(
        `
        UPDATE group_orders
        SET status = $2, updated_at = now()${timestampCol}
        WHERE id = $1
        `,
        [input.orderId, input.toStatus]
      );

      await client.query(
        `
        INSERT INTO order_status_history (
          order_id, from_status, to_status, changed_by_user_id, reason
        )
        VALUES ($1, $2, $3, $4, $5)
        `,
        [input.orderId, order.status, input.toStatus, input.actorUserId, input.reason]
      );

      if (input.initialTrackingEvent) {
        await client.query(
          `
          INSERT INTO delivery_tracking_events (
            order_id, stage, title, description, is_demo_tracking, provider_tracking_ref
          )
          VALUES ($1, $2, $3, $4, $5, $6)
          `,
          [
            input.orderId,
            input.initialTrackingEvent.stage,
            input.initialTrackingEvent.title,
            input.initialTrackingEvent.description,
            input.initialTrackingEvent.isDemoTracking,
            input.initialTrackingEvent.providerTrackingRef
          ]
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getGroupOrder(input.orderId);
    if (!updated) throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    return updated;
  }

  public async addOrderCartItem(input: AddOrderCartItemInput): Promise<GroupOrderDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const orderRes = await client.query<{
        status: GroupOrderStatus;
        order_deadline: Date;
        max_individual_budget: string | number | null;
        restaurant_snapshot: RestaurantDto;
        fulfillment_type: OrderFulfillmentType;
      }>(
        `
        SELECT status, order_deadline, max_individual_budget, restaurant_snapshot, fulfillment_type
        FROM group_orders
        WHERE id = $1
        FOR UPDATE
        `,
        [input.orderId]
      );
      const order = orderRes.rows[0];
      if (!order) {
        throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
      }

      if (order.status !== 'OPEN') {
        throw new AppError(
          order.status === 'LOCKED'
            ? 'This group order is locked and no longer accepts cart changes.'
            : `Cart modifications are only allowed while order is OPEN (current: ${order.status}).`,
          409,
          order.status === 'LOCKED' ? 'ORDER_LOCKED' : 'ORDER_NOT_OPEN'
        );
      }
      if (order.order_deadline.getTime() <= Date.now()) {
        throw new AppError(
          'The ordering deadline has passed; cart modifications are closed.',
          409,
          'ORDER_DEADLINE_PASSED'
        );
      }
      if (!input.menuItem.isAvailable) {
        throw new AppError(
          `${input.menuItem.name} is currently unavailable.`,
          400,
          'MENU_ITEM_UNAVAILABLE'
        );
      }

      const orderMaxBudget = toNumberOrNull(order.max_individual_budget);

      const partRes = await client.query<{
        id: string;
        budget_limit: string | number | null;
      }>(
        `
        INSERT INTO order_participants (order_id, user_id, budget_limit)
        VALUES ($1, $2, $3)
        ON CONFLICT (order_id, user_id)
        DO UPDATE SET order_id = EXCLUDED.order_id
        RETURNING id, budget_limit
        `,
        [input.orderId, input.userId, orderMaxBudget]
      );
      const participantId = partRes.rows[0].id;
      const participantBudgetLimit = toNumberOrNull(partRes.rows[0].budget_limit);

      const profileRes = await client.query<{ food_budget: string | number | null }>(
        'SELECT food_budget FROM user_profiles WHERE user_id = $1',
        [input.userId]
      );
      const profileFoodBudget = toNumberOrNull(profileRes.rows[0]?.food_budget ?? null);
      const effectiveBudget = resolveParticipantEffectiveBudgetUsd({
        orderMaxIndividualBudget: orderMaxBudget,
        participantBudgetLimit,
        profileFoodBudget
      });

      const unitCents = toCents(input.menuItem.price);
      const custCents = input.customizations.reduce((s, c) => s + toCents(c.priceDelta), 0);
      const newLineTotalCents = (unitCents + custCents) * input.quantity;
      const unitPrice = unitCents / 100;
      const customizationTotal = custCents / 100;

      const itemsRes = await client.query<{
        unit_price: string | number;
        customization_total: string | number;
        quantity: number;
      }>(
        'SELECT unit_price, customization_total, quantity FROM order_cart_items WHERE participant_id = $1',
        [participantId]
      );
      const existingSubtotalCents = itemsRes.rows.reduce(
        (sum, r) =>
          sum +
          (toCents(Number(r.unit_price)) + toCents(Number(r.customization_total))) *
            r.quantity,
        0
      );

      if (
        effectiveBudget !== null &&
        existingSubtotalCents + newLineTotalCents > toCents(effectiveBudget)
      ) {
        throw new AppError(
          `Adding this item ($${((existingSubtotalCents + newLineTotalCents) / 100).toFixed(2)}) exceeds your individual budget ($${effectiveBudget.toFixed(2)}).`,
          400,
          'BUDGET_EXCEEDED'
        );
      }

      const itemRes = await client.query<{ id: string }>(
        `
        INSERT INTO order_cart_items (
          order_id, participant_id, user_id, menu_item_id, item_name,
          unit_price, customization_total, quantity, special_instructions
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id
        `,
        [
          input.orderId,
          participantId,
          input.userId,
          input.menuItem.id,
          input.menuItem.name,
          unitPrice,
          customizationTotal,
          input.quantity,
          input.specialInstructions
        ]
      );
      const cartItemId = itemRes.rows[0].id;

      for (const cust of input.customizations) {
        await client.query(
          `
          INSERT INTO order_cart_item_customizations (
            cart_item_id, customization_id, group_name, option_name, price_delta
          )
          VALUES ($1, $2, $3, $4, $5)
          `,
          [cartItemId, cust.id, cust.groupName, cust.optionName, cust.priceDelta]
        );
      }

      await client.query('UPDATE group_orders SET updated_at = now() WHERE id = $1', [
        input.orderId
      ]);
      await this.recomputeAndSaveOrderCostTx(
        client,
        input.orderId,
        order.restaurant_snapshot,
        order.fulfillment_type
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getGroupOrder(input.orderId);
    if (!updated) throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    return updated;
  }

  public async updateOrderCartItem(input: UpdateOrderCartItemInput): Promise<GroupOrderDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const orderRes = await client.query<{
        status: GroupOrderStatus;
        order_deadline: Date;
        max_individual_budget: string | number | null;
        restaurant_snapshot: RestaurantDto;
        fulfillment_type: OrderFulfillmentType;
      }>(
        `
        SELECT status, order_deadline, max_individual_budget, restaurant_snapshot, fulfillment_type
        FROM group_orders
        WHERE id = $1
        FOR UPDATE
        `,
        [input.orderId]
      );
      const order = orderRes.rows[0];
      if (!order) {
        throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'OPEN') {
        throw new AppError(
          order.status === 'LOCKED'
            ? 'This group order is locked and no longer accepts cart changes.'
            : `Cart modifications are only allowed while order is OPEN (current: ${order.status}).`,
          409,
          order.status === 'LOCKED' ? 'ORDER_LOCKED' : 'ORDER_NOT_OPEN'
        );
      }
      if (order.order_deadline.getTime() <= Date.now()) {
        throw new AppError(
          'The ordering deadline has passed; cart modifications are closed.',
          409,
          'ORDER_DEADLINE_PASSED'
        );
      }

      const itemRes = await client.query<{
        id: string;
        participant_id: string;
        user_id: string;
        unit_price: string | number;
        customization_total: string | number;
        quantity: number;
      }>(
        `
        SELECT id, participant_id, user_id, unit_price, customization_total, quantity
        FROM order_cart_items
        WHERE id = $1 AND order_id = $2
        FOR UPDATE
        `,
        [input.cartItemId, input.orderId]
      );
      const item = itemRes.rows[0];
      if (!item) {
        throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
      }
      if (item.user_id !== input.actorUserId && !input.isHost) {
        throw new AppError('You can only modify your own cart items.', 403, 'CART_ITEM_FORBIDDEN');
      }

      const nextQty = input.quantity ?? item.quantity;
      const nextCustCents = input.customizations
        ? input.customizations.reduce((s, c) => s + toCents(c.priceDelta), 0)
        : toCents(Number(item.customization_total));
      const nextCustTotal = nextCustCents / 100;
      const unitCents = toCents(Number(item.unit_price));
      const nextLineTotalCents = (unitCents + nextCustCents) * nextQty;

      const otherRes = await client.query<{
        unit_price: string | number;
        customization_total: string | number;
        quantity: number;
      }>(
        `
        SELECT unit_price, customization_total, quantity
        FROM order_cart_items
        WHERE participant_id = $1 AND id <> $2
        `,
        [item.participant_id, item.id]
      );
      const otherSubtotalCents = otherRes.rows.reduce(
        (sum, r) =>
          sum +
          (toCents(Number(r.unit_price)) + toCents(Number(r.customization_total))) *
            r.quantity,
        0
      );

      const budgetRes = await client.query<{
        budget_limit: string | number | null;
        food_budget: string | number | null;
      }>(
        `
        SELECT op.budget_limit, up.food_budget
        FROM order_participants op
        LEFT JOIN user_profiles up ON up.user_id = op.user_id
        WHERE op.id = $1
        `,
        [item.participant_id]
      );
      const effectiveBudget = resolveParticipantEffectiveBudgetUsd({
        orderMaxIndividualBudget: toNumberOrNull(order.max_individual_budget),
        participantBudgetLimit: toNumberOrNull(budgetRes.rows[0]?.budget_limit ?? null),
        profileFoodBudget: toNumberOrNull(budgetRes.rows[0]?.food_budget ?? null)
      });

      if (
        effectiveBudget !== null &&
        otherSubtotalCents + nextLineTotalCents > toCents(effectiveBudget)
      ) {
        throw new AppError(
          `Updated total ($${((otherSubtotalCents + nextLineTotalCents) / 100).toFixed(2)}) exceeds the individual budget ($${effectiveBudget.toFixed(2)}).`,
          400,
          'BUDGET_EXCEEDED'
        );
      }

      await client.query(
        `
        UPDATE order_cart_items
        SET
          quantity = $2,
          customization_total = $3,
          special_instructions = COALESCE($4, special_instructions),
          updated_at = now()
        WHERE id = $1
        `,
        [item.id, nextQty, nextCustTotal, input.specialInstructions ?? null]
      );

      if (input.customizations) {
        await client.query(
          'DELETE FROM order_cart_item_customizations WHERE cart_item_id = $1',
          [item.id]
        );
        for (const cust of input.customizations) {
          await client.query(
            `
            INSERT INTO order_cart_item_customizations (
              cart_item_id, customization_id, group_name, option_name, price_delta
            )
            VALUES ($1, $2, $3, $4, $5)
            `,
            [item.id, cust.id, cust.groupName, cust.optionName, cust.priceDelta]
          );
        }
      }

      await client.query('UPDATE group_orders SET updated_at = now() WHERE id = $1', [
        input.orderId
      ]);
      await this.recomputeAndSaveOrderCostTx(
        client,
        input.orderId,
        order.restaurant_snapshot,
        order.fulfillment_type
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getGroupOrder(input.orderId);
    if (!updated) throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    return updated;
  }

  public async removeOrderCartItem(input: RemoveOrderCartItemInput): Promise<GroupOrderDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const orderRes = await client.query<{
        status: GroupOrderStatus;
        order_deadline: Date;
        restaurant_snapshot: RestaurantDto;
        fulfillment_type: OrderFulfillmentType;
      }>(
        `
        SELECT status, order_deadline, restaurant_snapshot, fulfillment_type
        FROM group_orders
        WHERE id = $1
        FOR UPDATE
        `,
        [input.orderId]
      );
      const order = orderRes.rows[0];
      if (!order) {
        throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'OPEN') {
        throw new AppError(
          order.status === 'LOCKED'
            ? 'This group order is locked and no longer accepts cart changes.'
            : `Cart modifications are only allowed while order is OPEN (current: ${order.status}).`,
          409,
          order.status === 'LOCKED' ? 'ORDER_LOCKED' : 'ORDER_NOT_OPEN'
        );
      }
      if (order.order_deadline.getTime() <= Date.now()) {
        throw new AppError(
          'The ordering deadline has passed; cart modifications are closed.',
          409,
          'ORDER_DEADLINE_PASSED'
        );
      }

      const itemRes = await client.query<{ id: string; user_id: string }>(
        'SELECT id, user_id FROM order_cart_items WHERE id = $1 AND order_id = $2',
        [input.cartItemId, input.orderId]
      );
      const item = itemRes.rows[0];
      if (!item) {
        throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
      }
      if (item.user_id !== input.actorUserId && !input.isHost) {
        throw new AppError('You can only remove your own cart items.', 403, 'CART_ITEM_FORBIDDEN');
      }

      await client.query('DELETE FROM order_cart_items WHERE id = $1', [item.id]);
      await client.query('UPDATE group_orders SET updated_at = now() WHERE id = $1', [
        input.orderId
      ]);
      await this.recomputeAndSaveOrderCostTx(
        client,
        input.orderId,
        order.restaurant_snapshot,
        order.fulfillment_type
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getGroupOrder(input.orderId);
    if (!updated) throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    return updated;
  }

  public async addDeliveryTrackingEvent(
    input: AddDeliveryTrackingEventInput
  ): Promise<GroupOrderDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const orderRes = await client.query<{ status: GroupOrderStatus }>(
        'SELECT status FROM group_orders WHERE id = $1 FOR UPDATE',
        [input.orderId]
      );
      const order = orderRes.rows[0];
      if (!order) {
        throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'PLACED' && order.status !== 'COMPLETED') {
        throw new AppError(
          'Delivery tracking events can only be added after the order is PLACED.',
          409,
          'ORDER_NOT_PLACED'
        );
      }

      await client.query(
        `
        INSERT INTO delivery_tracking_events (
          order_id, stage, title, description, is_demo_tracking, provider_tracking_ref
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [
          input.orderId,
          input.stage,
          input.title,
          input.description,
          input.isDemoTracking,
          input.providerTrackingRef
        ]
      );

      if (input.markOrderCompleted && order.status === 'PLACED') {
        await client.query(
          `
          UPDATE group_orders
          SET status = 'COMPLETED', completed_at = now(), updated_at = now()
          WHERE id = $1
          `,
          [input.orderId]
        );
        await client.query(
          `
          INSERT INTO order_status_history (
            order_id, from_status, to_status, changed_by_user_id, reason
          )
          VALUES ($1, 'PLACED', 'COMPLETED', $2, 'Delivery completed')
          `,
          [input.orderId, input.actorUserId]
        );
      } else {
        await client.query('UPDATE group_orders SET updated_at = now() WHERE id = $1', [
          input.orderId
        ]);
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getGroupOrder(input.orderId);
    if (!updated) throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    return updated;
  }

  // ==========================================
  // Part 6: SquadPay Sessions, Allocations, Ledger, Refunds & Reminders
  // ==========================================

  private async hydratePaymentSessions(
    rows: Array<{
      id: string;
      order_id: string;
      group_id: string;
      group_name: string;
      created_by_user_id: string;
      split_strategy: PaymentSplitStrategy;
      allocation_version: number;
      status: PaymentSessionStatus;
      provider_id: string;
      total_amount_cents: string | number;
      order_snapshot_json: PaymentOrderSnapshotDto;
      expires_at: Date | string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>
  ): Promise<PaymentSessionDto[]> {
    if (rows.length === 0) return [];
    const sessionIds = rows.map((r) => r.id);

    const allocsRes = await this.pool.query<{
      id: string;
      payment_session_id: string;
      user_id: string;
      full_name: string;
      avatar_url: string | null;
      group_role: GroupRole | null;
      strategy: PaymentSplitStrategy;
      allocation_version: number;
      item_subtotal_cents: string | number;
      tax_allocation_cents: string | number;
      delivery_allocation_cents: string | number;
      packaging_allocation_cents: string | number;
      discount_allocation_cents: string | number;
      amount_owed_cents: string | number;
      amount_paid_cents: string | number;
      amount_refunded_cents: string | number;
      payment_status: ParticipantPaymentStatus;
      line_items_json: PaymentOrderSnapshotItemDto[];
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `
      SELECT
        pa.*,
        p.full_name,
        p.avatar_url,
        gm.role AS group_role
      FROM payment_allocations pa
      INNER JOIN user_profiles p ON p.user_id = pa.user_id
      INNER JOIN payment_sessions ps ON ps.id = pa.payment_session_id
      LEFT JOIN group_memberships gm ON gm.group_id = ps.group_id AND gm.user_id = pa.user_id
      WHERE pa.payment_session_id = ANY($1::uuid[])
      ORDER BY (gm.role = 'HOST') DESC, pa.created_at ASC
      `,
      [sessionIds]
    );

    const attemptsRes = await this.pool.query<{
      id: string;
      payment_session_id: string;
      allocation_id: string;
      user_id: string;
      user_name: string;
      amount_cents: string | number;
      provider_id: string;
      payment_method_placeholder: PaymentMethodPlaceholder;
      idempotency_key: string;
      transaction_reference: string;
      status: PaymentAttemptStatus;
      failure_reason: string | null;
      created_at: Date | string;
      completed_at: Date | string | null;
    }>(
      `
      SELECT pa.*, p.full_name AS user_name
      FROM payment_attempts pa
      INNER JOIN user_profiles p ON p.user_id = pa.user_id
      WHERE pa.payment_session_id = ANY($1::uuid[])
      ORDER BY pa.created_at DESC
      `,
      [sessionIds]
    );

    const ledgerRes = await this.pool.query<{
      id: string;
      payment_session_id: string;
      user_id: string;
      user_name: string;
      payment_attempt_id: string | null;
      event_type: PaymentLedgerEventType;
      amount_cents: string | number;
      transaction_reference: string;
      status: string;
      idempotency_key: string | null;
      notes: string;
      created_at: Date | string;
    }>(
      `
      SELECT ple.*, p.full_name AS user_name
      FROM payment_ledger_entries ple
      INNER JOIN user_profiles p ON p.user_id = ple.user_id
      WHERE ple.payment_session_id = ANY($1::uuid[])
      ORDER BY ple.created_at ASC
      `,
      [sessionIds]
    );

    const refundsRes = await this.pool.query<{
      id: string;
      payment_session_id: string;
      allocation_id: string;
      user_id: string;
      user_name: string;
      payment_attempt_id: string;
      initiated_by_user_id: string;
      amount_cents: string | number;
      reason: string;
      status: PaymentRefundStatus;
      transaction_reference: string;
      created_at: Date | string;
    }>(
      `
      SELECT pr.*, p.full_name AS user_name
      FROM payment_refunds pr
      INNER JOIN user_profiles p ON p.user_id = pr.user_id
      WHERE pr.payment_session_id = ANY($1::uuid[])
      ORDER BY pr.created_at DESC
      `,
      [sessionIds]
    );

    const remindersRes = await this.pool.query<{
      id: string;
      payment_session_id: string;
      target_user_id: string;
      target_user_name: string;
      sent_by_user_id: string;
      sent_by_user_name: string;
      outstanding_cents: string | number;
      message: string;
      created_at: Date | string;
    }>(
      `
      SELECT
        pr.*,
        tp.full_name AS target_user_name,
        sp.full_name AS sent_by_user_name
      FROM payment_reminders pr
      INNER JOIN user_profiles tp ON tp.user_id = pr.target_user_id
      INNER JOIN user_profiles sp ON sp.user_id = pr.sent_by_user_id
      WHERE pr.payment_session_id = ANY($1::uuid[])
      ORDER BY pr.created_at DESC
      `,
      [sessionIds]
    );

    const allocMap = new Map<string, PaymentAllocationDto[]>();
    for (const a of allocsRes.rows) {
      const owed = Number(a.amount_owed_cents);
      const paid = Number(a.amount_paid_cents);
      const list = allocMap.get(a.payment_session_id) ?? [];
      list.push({
        id: a.id,
        paymentSessionId: a.payment_session_id,
        userId: a.user_id,
        fullName: a.full_name,
        avatarUrl: a.avatar_url,
        role: a.group_role ?? 'MEMBER',
        strategy: a.strategy,
        allocationVersion: a.allocation_version,
        itemSubtotalCents: Number(a.item_subtotal_cents),
        taxAllocationCents: Number(a.tax_allocation_cents),
        deliveryAllocationCents: Number(a.delivery_allocation_cents),
        packagingAllocationCents: Number(a.packaging_allocation_cents),
        discountAllocationCents: Number(a.discount_allocation_cents),
        amountOwedCents: owed,
        amountPaidCents: paid,
        amountRefundedCents: Number(a.amount_refunded_cents),
        outstandingCents: Math.max(0, owed - paid),
        paymentStatus: a.payment_status,
        lineItems: a.line_items_json ?? [],
        createdAt: toIso(a.created_at),
        updatedAt: toIso(a.updated_at)
      });
      allocMap.set(a.payment_session_id, list);
    }

    const attemptMap = new Map<string, PaymentAttemptDto[]>();
    for (const at of attemptsRes.rows) {
      const list = attemptMap.get(at.payment_session_id) ?? [];
      list.push({
        id: at.id,
        paymentSessionId: at.payment_session_id,
        allocationId: at.allocation_id,
        userId: at.user_id,
        userName: at.user_name,
        amountCents: Number(at.amount_cents),
        currency: 'USD',
        providerId: at.provider_id,
        paymentMethodPlaceholder: at.payment_method_placeholder,
        idempotencyKey: at.idempotency_key,
        transactionReference: at.transaction_reference,
        status: at.status,
        failureReason: at.failure_reason,
        isSimulated: true,
        createdAt: toIso(at.created_at),
        completedAt: at.completed_at ? toIso(at.completed_at) : null
      });
      attemptMap.set(at.payment_session_id, list);
    }

    const ledgerMap = new Map<string, PaymentLedgerEntryDto[]>();
    for (const le of ledgerRes.rows) {
      const list = ledgerMap.get(le.payment_session_id) ?? [];
      list.push({
        id: le.id,
        paymentSessionId: le.payment_session_id,
        userId: le.user_id,
        userName: le.user_name,
        paymentAttemptId: le.payment_attempt_id,
        eventType: le.event_type,
        amountCents: Number(le.amount_cents),
        currency: 'USD',
        transactionReference: le.transaction_reference,
        status: le.status,
        idempotencyKey: le.idempotency_key,
        notes: le.notes,
        isSimulated: true,
        createdAt: toIso(le.created_at)
      });
      ledgerMap.set(le.payment_session_id, list);
    }

    const refundMap = new Map<string, PaymentRefundDto[]>();
    for (const rf of refundsRes.rows) {
      const list = refundMap.get(rf.payment_session_id) ?? [];
      list.push({
        id: rf.id,
        paymentSessionId: rf.payment_session_id,
        allocationId: rf.allocation_id,
        userId: rf.user_id,
        userName: rf.user_name,
        paymentAttemptId: rf.payment_attempt_id,
        initiatedByUserId: rf.initiated_by_user_id,
        amountCents: Number(rf.amount_cents),
        currency: 'USD',
        reason: rf.reason,
        status: rf.status,
        transactionReference: rf.transaction_reference,
        isSimulated: true,
        createdAt: toIso(rf.created_at)
      });
      refundMap.set(rf.payment_session_id, list);
    }

    const reminderMap = new Map<string, PaymentReminderDto[]>();
    for (const rm of remindersRes.rows) {
      const list = reminderMap.get(rm.payment_session_id) ?? [];
      list.push({
        id: rm.id,
        paymentSessionId: rm.payment_session_id,
        targetUserId: rm.target_user_id,
        targetUserName: rm.target_user_name,
        sentByUserId: rm.sent_by_user_id,
        sentByUserName: rm.sent_by_user_name,
        outstandingCents: Number(rm.outstanding_cents),
        message: rm.message,
        channel: 'IN_APP_ONLY',
        createdAt: toIso(rm.created_at)
      });
      reminderMap.set(rm.payment_session_id, list);
    }

    return rows.map((row) => {
      const totalCents = Number(row.total_amount_cents);
      const expiresAtIso = row.expires_at ? toIso(row.expires_at) : null;
      const isExpired = isPaymentSessionExpired(row.status, expiresAtIso);
      const effectiveStatus: PaymentSessionStatus = isExpired ? 'EXPIRED' : row.status;
      const allocations = (allocMap.get(row.id) ?? []).map((a) => ({
        ...a,
        outstandingCents:
          effectiveStatus === 'CANCELLED' ||
          effectiveStatus === 'EXPIRED' ||
          effectiveStatus === 'REFUNDED'
            ? 0
            : a.outstandingCents
      }));

      return {
        id: row.id,
        orderId: row.order_id,
        groupId: row.group_id,
        groupName: row.group_name,
        createdByUserId: row.created_by_user_id,
        currency: 'USD',
        splitStrategy: row.split_strategy,
        allocationVersion: row.allocation_version,
        status: effectiveStatus,
        isDemoMode: true,
        demoNotice: DEMO_PAYMENT_NOTICE,
        providerId: row.provider_id,
        totalAmountCents: totalCents,
        expiresAt: expiresAtIso,
        isExpired,
        orderSnapshot: row.order_snapshot_json,
        allocations,
        attempts: attemptMap.get(row.id) ?? [],
        ledgerEntries: ledgerMap.get(row.id) ?? [],
        refunds: refundMap.get(row.id) ?? [],
        reminders: reminderMap.get(row.id) ?? [],
        reconciliation: buildPaymentReconciliation(totalCents, allocations),
        createdAt: toIso(row.created_at),
        updatedAt: toIso(row.updated_at)
      };
    });
  }

  private async expireSinglePaymentSessionInTx(
    client: pg.PoolClient,
    sessionId: string
  ): Promise<void> {
    await client.query(
      "UPDATE payment_sessions SET status = 'EXPIRED', updated_at = now() WHERE id = $1",
      [sessionId]
    );
    await client.query(
      `
      UPDATE payment_allocations
      SET payment_status = 'CANCELLED', updated_at = now()
      WHERE payment_session_id = $1 AND payment_status IN ('PENDING', 'FAILED')
      `,
      [sessionId]
    );
  }

  public async createPaymentSession(
    input: CreatePaymentSessionInput
  ): Promise<PaymentSessionDto> {
    const client = await this.pool.connect();
    let sessionId = '';
    try {
      await client.query('BEGIN');

      const expiredActive = await client.query<{ id: string }>(
        `
        UPDATE payment_sessions
        SET status = 'EXPIRED', updated_at = now()
        WHERE order_id = $1
          AND status IN ('CREATED', 'ALLOCATED', 'AWAITING_PAYMENT', 'PARTIALLY_PAID')
          AND expires_at IS NOT NULL
          AND expires_at <= now()
        RETURNING id
        `,
        [input.orderId]
      );
      for (const row of expiredActive.rows) {
        await client.query(
          `
          UPDATE payment_allocations
          SET payment_status = 'CANCELLED', updated_at = now()
          WHERE payment_session_id = $1 AND payment_status IN ('PENDING', 'FAILED')
          `,
          [row.id]
        );
      }

      const sessRes = await client.query<{ id: string }>(
        `
        INSERT INTO payment_sessions (
          order_id, group_id, created_by_user_id, split_strategy,
          allocation_version, status, provider_id, total_amount_cents,
          order_snapshot_json, expires_at
        )
        VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8::jsonb, $9)
        RETURNING id
        `,
        [
          input.orderId,
          input.groupId,
          input.createdByUserId,
          input.splitStrategy,
          input.initialStatus,
          input.providerId,
          input.orderSnapshot.totalCents,
          JSON.stringify(input.orderSnapshot),
          input.expiresAt
        ]
      );
      sessionId = sessRes.rows[0].id;

      for (const a of input.allocations) {
        await client.query(
          `
          INSERT INTO payment_allocations (
            payment_session_id, user_id, strategy, allocation_version,
            item_subtotal_cents, tax_allocation_cents, delivery_allocation_cents,
            packaging_allocation_cents, discount_allocation_cents, amount_owed_cents,
            payment_status, line_items_json
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
          `,
          [
            sessionId,
            a.userId,
            a.strategy,
            a.allocationVersion,
            a.itemSubtotalCents,
            a.taxAllocationCents,
            a.deliveryAllocationCents,
            a.packagingAllocationCents,
            a.discountAllocationCents,
            a.amountOwedCents,
            a.paymentStatus,
            JSON.stringify(a.lineItems)
          ]
        );

        if (a.amountOwedCents > 0) {
          await client.query(
            `
            INSERT INTO payment_ledger_entries (
              payment_session_id, user_id, event_type, amount_cents,
              transaction_reference, status, notes, is_simulated
            )
            VALUES ($1, $2, 'OBLIGATION_CREATED', $3, $4, 'RECORDED', $5, true)
            `,
            [
              sessionId,
              a.userId,
              a.amountOwedCents,
              `OBL-V1-${a.userId.slice(0, 6).toUpperCase()}`,
              `Initial ${input.splitStrategy} allocation v1 created`
            ]
          );
        }
      }

      await client.query(
        `
        INSERT INTO payment_provider_events (
          payment_session_id, provider_id, event_name, payload_json, is_simulated
        )
        VALUES ($1, $2, 'SESSION_CREATED', $3::jsonb, true)
        `,
        [
          sessionId,
          input.providerId,
          JSON.stringify({ strategy: input.splitStrategy, totalCents: input.orderSnapshot.totalCents })
        ]
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      const pgCode = (error as { code?: string }).code;
      if (pgCode === '23505') {
        throw new AppError(
          'An active or completed payment session already exists for this order.',
          409,
          'PAYMENT_SESSION_ALREADY_EXISTS'
        );
      }
      throw error;
    } finally {
      client.release();
    }

    const created = await this.getPaymentSession(sessionId);
    if (!created) {
      throw new AppError('Failed to load created payment session.', 500, 'PAYMENT_SESSION_LOAD_FAILED');
    }
    return created;
  }

  public async listPaymentSessionsForUser(userId: string): Promise<PaymentSessionDto[]> {
    const res = await this.pool.query(
      `
      SELECT ps.*, g.name AS group_name
      FROM payment_sessions ps
      INNER JOIN groups g ON g.id = ps.group_id
      INNER JOIN group_memberships gm ON gm.group_id = ps.group_id AND gm.user_id = $1
      ORDER BY ps.created_at DESC
      LIMIT 40
      `,
      [userId]
    );
    return this.hydratePaymentSessions(res.rows);
  }

  public async listPaymentSessionsForGroup(groupId: string): Promise<PaymentSessionDto[]> {
    const res = await this.pool.query(
      `
      SELECT ps.*, g.name AS group_name
      FROM payment_sessions ps
      INNER JOIN groups g ON g.id = ps.group_id
      WHERE ps.group_id = $1
      ORDER BY ps.created_at DESC
      LIMIT 40
      `,
      [groupId]
    );
    return this.hydratePaymentSessions(res.rows);
  }

  public async getPaymentSession(sessionId: string): Promise<PaymentSessionDto | null> {
    const res = await this.pool.query(
      `
      SELECT ps.*, g.name AS group_name
      FROM payment_sessions ps
      INNER JOIN groups g ON g.id = ps.group_id
      WHERE ps.id = $1
      LIMIT 1
      `,
      [sessionId]
    );
    if (res.rows.length === 0) return null;
    const hydrated = await this.hydratePaymentSessions(res.rows);
    return hydrated[0] ?? null;
  }

  public async getPaymentSessionByOrderId(orderId: string): Promise<PaymentSessionDto | null> {
    const res = await this.pool.query(
      `
      SELECT ps.*, g.name AS group_name
      FROM payment_sessions ps
      INNER JOIN groups g ON g.id = ps.group_id
      WHERE ps.order_id = $1
      ORDER BY (
        ps.status NOT IN ('CANCELLED', 'EXPIRED', 'REFUNDED')
        AND (ps.expires_at IS NULL OR ps.expires_at > now())
      ) DESC, ps.created_at DESC
      LIMIT 1
      `,
      [orderId]
    );
    if (res.rows.length === 0) return null;
    const hydrated = await this.hydratePaymentSessions(res.rows);
    return hydrated[0] ?? null;
  }

  public async applyPaymentStrategyAllocations(
    input: ApplyPaymentStrategyInput
  ): Promise<PaymentSessionDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const sessRes = await client.query<{
        status: PaymentSessionStatus;
        allocation_version: number;
        expires_at: Date | null;
      }>(
        `
        SELECT status, allocation_version, expires_at
        FROM payment_sessions
        WHERE id = $1
        FOR UPDATE
        `,
        [input.sessionId]
      );
      const sess = sessRes.rows[0];
      if (!sess) {
        throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
      }

      if (!['CREATED', 'ALLOCATED', 'AWAITING_PAYMENT'].includes(sess.status)) {
        throw new AppError(
          `Cannot change payment strategy while session status is ${sess.status}.`,
          409,
          'STRATEGY_LOCKED_AFTER_PAYMENT'
        );
      }

      if (sess.expires_at && sess.expires_at.getTime() <= Date.now()) {
        await this.expireSinglePaymentSessionInTx(client, input.sessionId);
        await client.query('COMMIT');
        throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
      }

      const paidCountRes = await client.query<{ cnt: string }>(
        "SELECT count(*)::text AS cnt FROM payment_attempts WHERE payment_session_id = $1 AND status = 'SUCCEEDED'",
        [input.sessionId]
      );
      if (Number(paidCountRes.rows[0]?.cnt ?? 0) > 0) {
        throw new AppError(
          'Cannot change split strategy after simulated payments have succeeded.',
          409,
          'STRATEGY_LOCKED_AFTER_PAYMENT'
        );
      }

      const nextVersion = sess.allocation_version + 1;
      const nextStatus: PaymentSessionStatus = input.openForCheckout
        ? 'AWAITING_PAYMENT'
        : 'ALLOCATED';

      await client.query(
        `
        UPDATE payment_sessions
        SET
          split_strategy = $2,
          allocation_version = $3,
          status = $4,
          updated_at = now()
        WHERE id = $1
        `,
        [input.sessionId, input.splitStrategy, nextVersion, nextStatus]
      );

      await client.query('DELETE FROM payment_allocations WHERE payment_session_id = $1', [
        input.sessionId
      ]);

      for (const a of input.allocations) {
        await client.query(
          `
          INSERT INTO payment_allocations (
            payment_session_id, user_id, strategy, allocation_version,
            item_subtotal_cents, tax_allocation_cents, delivery_allocation_cents,
            packaging_allocation_cents, discount_allocation_cents, amount_owed_cents,
            payment_status, line_items_json
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
          `,
          [
            input.sessionId,
            a.userId,
            a.strategy,
            nextVersion,
            a.itemSubtotalCents,
            a.taxAllocationCents,
            a.deliveryAllocationCents,
            a.packagingAllocationCents,
            a.discountAllocationCents,
            a.amountOwedCents,
            a.paymentStatus,
            JSON.stringify(a.lineItems)
          ]
        );

        if (a.amountOwedCents > 0) {
          await client.query(
            `
            INSERT INTO payment_ledger_entries (
              payment_session_id, user_id, event_type, amount_cents,
              transaction_reference, status, notes, is_simulated
            )
            VALUES ($1, $2, 'OBLIGATION_CREATED', $3, $4, 'RECORDED', $5, true)
            `,
            [
              input.sessionId,
              a.userId,
              a.amountOwedCents,
              `OBL-V${nextVersion}-${a.userId.slice(0, 6).toUpperCase()}`,
              `Updated ${input.splitStrategy} allocation v${nextVersion}`
            ]
          );
        }
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getPaymentSession(input.sessionId);
    if (!updated) throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    return updated;
  }

  public async recordPaymentAttempt(input: RecordPaymentAttemptInput): Promise<{
    session: PaymentSessionDto;
    attempt: PaymentAttemptDto;
    idempotentReplay: boolean;
  }> {
    const client = await this.pool.connect();
    let attemptId = '';
    let idempotentReplay = false;

    try {
      await client.query('BEGIN');

      const sessRes = await client.query<{
        status: PaymentSessionStatus;
        expires_at: Date | null;
      }>(
        'SELECT status, expires_at FROM payment_sessions WHERE id = $1 FOR UPDATE',
        [input.sessionId]
      );
      const sess = sessRes.rows[0];
      if (!sess) {
        throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
      }

      const existingAttemptRes = await client.query<{ id: string }>(
        `
        SELECT id
        FROM payment_attempts
        WHERE payment_session_id = $1 AND user_id = $2 AND idempotency_key = $3
        LIMIT 1
        `,
        [input.sessionId, input.userId, input.idempotencyKey]
      );
      if (existingAttemptRes.rows[0]) {
        attemptId = existingAttemptRes.rows[0].id;
        idempotentReplay = true;
        await client.query('COMMIT');
      } else {
        if (!['ALLOCATED', 'AWAITING_PAYMENT', 'PARTIALLY_PAID'].includes(sess.status)) {
          throw new AppError(
            `Cannot initiate payment while session status is ${sess.status}.`,
            409,
            'PAYMENT_SESSION_NOT_PAYABLE'
          );
        }

        if (sess.expires_at && sess.expires_at.getTime() <= Date.now()) {
          await this.expireSinglePaymentSessionInTx(client, input.sessionId);
          await client.query('COMMIT');
          throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
        }

        const allocRes = await client.query<{
          id: string;
          amount_owed_cents: string | number;
          amount_paid_cents: string | number;
          payment_status: ParticipantPaymentStatus;
        }>(
          `
          SELECT id, amount_owed_cents, amount_paid_cents, payment_status
          FROM payment_allocations
          WHERE payment_session_id = $1 AND user_id = $2
          FOR UPDATE
          `,
          [input.sessionId, input.userId]
        );
        const alloc = allocRes.rows[0];
        if (!alloc) {
          throw new AppError(
            'No payment allocation exists for this user in the session.',
            404,
            'ALLOCATION_NOT_FOUND'
          );
        }

        const owedCents = Number(alloc.amount_owed_cents);
        const paidCents = Number(alloc.amount_paid_cents);
        if (owedCents <= 0) {
          throw new AppError(
            'Your payment obligation for this split strategy is $0.00.',
            400,
            'ZERO_PAYMENT_OBLIGATION'
          );
        }
        if (alloc.payment_status === 'PAID' || paidCents >= owedCents) {
          throw new AppError(
            'Your payment obligation has already been settled in simulation.',
            409,
            'ALREADY_PAID'
          );
        }

        const amountToPay = owedCents - paidCents;
        const simResult = await input.executeSimulation(amountToPay);

        const attRes = await client.query<{ id: string }>(
          `
          INSERT INTO payment_attempts (
            payment_session_id, allocation_id, user_id, amount_cents,
            provider_id, payment_method_placeholder, idempotency_key,
            transaction_reference, status, failure_reason, is_simulated, completed_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, now())
          RETURNING id
          `,
          [
            input.sessionId,
            alloc.id,
            input.userId,
            amountToPay,
            input.providerId,
            input.paymentMethodPlaceholder,
            input.idempotencyKey,
            simResult.transactionReference,
            simResult.status,
            simResult.failureReason
          ]
        );
        attemptId = attRes.rows[0].id;

        await client.query(
          `
          INSERT INTO payment_ledger_entries (
            payment_session_id, user_id, payment_attempt_id, event_type,
            amount_cents, transaction_reference, status, idempotency_key, notes, is_simulated
          )
          VALUES ($1, $2, $3, 'PAYMENT_ATTEMPT_INITIATED', $4, $5, 'INITIATED', $6, $7, true)
          `,
          [
            input.sessionId,
            input.userId,
            attemptId,
            amountToPay,
            simResult.transactionReference,
            input.idempotencyKey,
            `Simulated ${input.paymentMethodPlaceholder} checkout initiated`
          ]
        );

        if (simResult.status === 'SUCCEEDED') {
          await client.query(
            `
            UPDATE payment_allocations
            SET amount_paid_cents = amount_owed_cents, payment_status = 'PAID', updated_at = now()
            WHERE id = $1
            `,
            [alloc.id]
          );
          await client.query(
            `
            INSERT INTO payment_ledger_entries (
              payment_session_id, user_id, payment_attempt_id, event_type,
              amount_cents, transaction_reference, status, idempotency_key, notes, is_simulated
            )
            VALUES ($1, $2, $3, 'PAYMENT_SIMULATION_SUCCEEDED', $4, $5, 'SUCCEEDED', $6, $7, true)
            `,
            [
              input.sessionId,
              input.userId,
              attemptId,
              amountToPay,
              simResult.transactionReference,
              input.idempotencyKey,
              'Simulated payment succeeded (no real money charged or transferred).'
            ]
          );
        } else {
          await client.query(
            "UPDATE payment_allocations SET payment_status = 'FAILED', updated_at = now() WHERE id = $1",
            [alloc.id]
          );
          await client.query(
            `
            INSERT INTO payment_ledger_entries (
              payment_session_id, user_id, payment_attempt_id, event_type,
              amount_cents, transaction_reference, status, idempotency_key, notes, is_simulated
            )
            VALUES ($1, $2, $3, 'PAYMENT_SIMULATION_FAILED', $4, $5, 'FAILED', $6, $7, true)
            `,
            [
              input.sessionId,
              input.userId,
              attemptId,
              amountToPay,
              simResult.transactionReference,
              input.idempotencyKey,
              simResult.failureReason ?? 'Simulated payment failed.'
            ]
          );
        }

        await client.query(
          `
          INSERT INTO payment_provider_events (
            payment_session_id, payment_attempt_id, provider_id, event_name, payload_json, is_simulated
          )
          VALUES ($1, $2, $3, $4, $5::jsonb, true)
          `,
          [
            input.sessionId,
            attemptId,
            input.providerId,
            simResult.status === 'SUCCEEDED' ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
            JSON.stringify(simResult.providerPayload)
          ]
        );

        const summaryRes = await client.query<{
          amount_owed_cents: string | number;
          amount_paid_cents: string | number;
          amount_refunded_cents: string | number;
        }>(
          `
          SELECT amount_owed_cents, amount_paid_cents, amount_refunded_cents
          FROM payment_allocations
          WHERE payment_session_id = $1
          `,
          [input.sessionId]
        );
        const nextSessionStatus = derivePaymentSessionStatusAfterRefund(
          summaryRes.rows.map((r) => ({
            amountOwedCents: Number(r.amount_owed_cents),
            amountPaidCents: Number(r.amount_paid_cents),
            amountRefundedCents: Number(r.amount_refunded_cents)
          }))
        );

        await client.query(
          'UPDATE payment_sessions SET status = $2, updated_at = now() WHERE id = $1',
          [input.sessionId, nextSessionStatus]
        );

        await client.query('COMMIT');
      }
    } catch (error) {
      await client.query('ROLLBACK');
      const pgCode = (error as { code?: string }).code;
      if (pgCode === '23505') {
        const existing = await this.pool.query<{ id: string }>(
          `
          SELECT id
          FROM payment_attempts
          WHERE payment_session_id = $1 AND user_id = $2 AND idempotency_key = $3
          LIMIT 1
          `,
          [input.sessionId, input.userId, input.idempotencyKey]
        );
        if (existing.rows[0]) {
          const replaySession = await this.getPaymentSession(input.sessionId);
          if (replaySession) {
            const replayAttempt =
              replaySession.attempts.find((a) => a.id === existing.rows[0].id) ??
              replaySession.attempts[0];
            return {
              session: replaySession,
              attempt: replayAttempt,
              idempotentReplay: true
            };
          }
        }
      }
      throw error;
    } finally {
      client.release();
    }

    const session = await this.getPaymentSession(input.sessionId);
    if (!session) {
      throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    }
    const attempt = session.attempts.find((a) => a.id === attemptId) ?? session.attempts[0];
    return { session, attempt, idempotentReplay };
  }

  public async refundPaymentAllocation(
    input: RefundPaymentAllocationInput
  ): Promise<PaymentSessionDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const sessRes = await client.query<{
        status: PaymentSessionStatus;
        expires_at: Date | null;
      }>(
        'SELECT status, expires_at FROM payment_sessions WHERE id = $1 FOR UPDATE',
        [input.sessionId]
      );
      const sess = sessRes.rows[0];
      if (!sess) {
        throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
      }

      if (input.idempotencyKey) {
        const existingRefund = await client.query<{ id: string }>(
          `
          SELECT id
          FROM payment_refunds
          WHERE payment_session_id = $1 AND user_id = $2 AND idempotency_key = $3
          LIMIT 1
          `,
          [input.sessionId, input.targetUserId, input.idempotencyKey]
        );
        if (existingRefund.rows[0]) {
          await client.query('COMMIT');
          const replaySession = await this.getPaymentSession(input.sessionId);
          if (!replaySession) {
            throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
          }
          return replaySession;
        }
      }

      if (['CANCELLED', 'EXPIRED', 'REFUNDED'].includes(sess.status)) {
        throw new AppError(
          `Refunds cannot be processed while payment session status is ${sess.status}.`,
          409,
          'CANNOT_REFUND_SESSION'
        );
      }

      if (
        !NON_EXPIRABLE_PAYMENT_STATUSES.includes(sess.status) &&
        sess.expires_at &&
        sess.expires_at.getTime() <= Date.now()
      ) {
        await this.expireSinglePaymentSessionInTx(client, input.sessionId);
        await client.query('COMMIT');
        throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
      }

      const allocRes = await client.query<{
        id: string;
        amount_paid_cents: string | number;
        amount_refunded_cents: string | number;
      }>(
        `
        SELECT id, amount_paid_cents, amount_refunded_cents
        FROM payment_allocations
        WHERE payment_session_id = $1 AND user_id = $2
        FOR UPDATE
        `,
        [input.sessionId, input.targetUserId]
      );
      const alloc = allocRes.rows[0];
      if (!alloc) {
        throw new AppError('Participant allocation not found.', 404, 'ALLOCATION_NOT_FOUND');
      }

      const paid = Number(alloc.amount_paid_cents);
      const refunded = Number(alloc.amount_refunded_cents);
      const refundable = paid - refunded;
      if (refundable <= 0) {
        throw new AppError(
          'No refundable simulated balance remains for this participant.',
          400,
          'NO_REFUNDABLE_BALANCE'
        );
      }

      const refundAmount = input.amountCents ?? refundable;
      if (refundAmount <= 0 || refundAmount > refundable) {
        throw new AppError(
          `Refund amount must be between 1 and ${refundable} cents.`,
          400,
          'REFUND_EXCEEDS_PAID'
        );
      }

      const attemptRes = await client.query<{
        id: string;
        transaction_reference: string;
      }>(
        `
        SELECT id, transaction_reference
        FROM payment_attempts
        WHERE payment_session_id = $1 AND user_id = $2 AND status = 'SUCCEEDED'
        ORDER BY created_at DESC
        LIMIT 1
        `,
        [input.sessionId, input.targetUserId]
      );
      const attempt = attemptRes.rows[0];
      if (!attempt) {
        throw new AppError('Original succeeded payment attempt not found.', 404, 'ATTEMPT_NOT_FOUND');
      }

      const simRefund = await input.executeRefund({
        amountCents: refundAmount,
        originalTransactionRef: attempt.transaction_reference
      });
      if (simRefund.status !== 'COMPLETED') {
        throw new AppError(
          simRefund.status === 'FAILED'
            ? 'Simulated refund failed; no refundable balance was altered.'
            : `Unsupported refund status "${String(simRefund.status)}" returned by payment provider.`,
          simRefund.status === 'FAILED' ? 502 : 400,
          'INVALID_REFUND_STATUS'
        );
      }

      await client.query(
        `
        INSERT INTO payment_refunds (
          payment_session_id, allocation_id, user_id, payment_attempt_id,
          initiated_by_user_id, amount_cents, reason, status, transaction_reference,
          idempotency_key, is_simulated
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)
        `,
        [
          input.sessionId,
          alloc.id,
          input.targetUserId,
          attempt.id,
          input.initiatedByUserId,
          refundAmount,
          input.reason,
          simRefund.status,
          simRefund.transactionReference,
          input.idempotencyKey ?? null
        ]
      );

      const newRefundedTotal = refunded + refundAmount;
      const nextStatus: ParticipantPaymentStatus =
        newRefundedTotal >= paid ? 'REFUNDED' : 'PARTIALLY_REFUNDED';

      await client.query(
        `
        UPDATE payment_allocations
        SET amount_refunded_cents = $2, payment_status = $3, updated_at = now()
        WHERE id = $1
        `,
        [alloc.id, newRefundedTotal, nextStatus]
      );

      await client.query(
        `
        INSERT INTO payment_ledger_entries (
          payment_session_id, user_id, payment_attempt_id, event_type,
          amount_cents, transaction_reference, status, idempotency_key, notes, is_simulated
        )
        VALUES ($1, $2, $3, 'PAYMENT_REFUNDED', $4, $5, 'REFUNDED', $6, $7, true)
        `,
        [
          input.sessionId,
          input.targetUserId,
          attempt.id,
          refundAmount,
          simRefund.transactionReference,
          input.idempotencyKey ?? null,
          `Simulated refund: ${input.reason} (no real bank/UPI transfer).`
        ]
      );

      const allAllocsRes = await client.query<{
        amount_owed_cents: string | number;
        amount_paid_cents: string | number;
        amount_refunded_cents: string | number;
      }>(
        `
        SELECT amount_owed_cents, amount_paid_cents, amount_refunded_cents
        FROM payment_allocations
        WHERE payment_session_id = $1
        FOR UPDATE
        `,
        [input.sessionId]
      );
      const nextSessionStatus = derivePaymentSessionStatusAfterRefund(
        allAllocsRes.rows.map((r) => ({
          amountOwedCents: Number(r.amount_owed_cents),
          amountPaidCents: Number(r.amount_paid_cents),
          amountRefundedCents: Number(r.amount_refunded_cents)
        }))
      );

      await client.query(
        'UPDATE payment_sessions SET status = $2, updated_at = now() WHERE id = $1',
        [input.sessionId, nextSessionStatus]
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getPaymentSession(input.sessionId);
    if (!updated) throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    return updated;
  }

  public async cancelPaymentSession(
    input: CancelPaymentSessionInput
  ): Promise<PaymentSessionDto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const sessRes = await client.query<{
        status: PaymentSessionStatus;
        expires_at: Date | null;
      }>(
        'SELECT status, expires_at FROM payment_sessions WHERE id = $1 FOR UPDATE',
        [input.sessionId]
      );
      const sess = sessRes.rows[0];
      if (!sess) {
        throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
      }
      if (NON_EXPIRABLE_PAYMENT_STATUSES.includes(sess.status)) {
        throw new AppError(
          `Cannot cancel payment session in ${sess.status} state.`,
          409,
          'CANNOT_CANCEL_SESSION'
        );
      }
      if (sess.expires_at && sess.expires_at.getTime() <= Date.now()) {
        await this.expireSinglePaymentSessionInTx(client, input.sessionId);
        await client.query('COMMIT');
        throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
      }

      const allocsRes = await client.query<{
        id: string;
        user_id: string;
        amount_owed_cents: string | number;
        amount_paid_cents: string | number;
        amount_refunded_cents: string | number;
        payment_status: ParticipantPaymentStatus;
      }>(
        'SELECT * FROM payment_allocations WHERE payment_session_id = $1 FOR UPDATE',
        [input.sessionId]
      );

      const pendingSimRefunds: Array<{
        allocId: string;
        userId: string;
        attemptId: string;
        paid: number;
        refundable: number;
        transactionReference: string;
        status: 'COMPLETED';
      }> = [];

      for (const alloc of allocsRes.rows) {
        const paid = Number(alloc.amount_paid_cents);
        const refunded = Number(alloc.amount_refunded_cents);
        const refundable = paid - refunded;
        if (refundable > 0) {
          const attRes = await client.query<{
            id: string;
            transaction_reference: string;
          }>(
            `
            SELECT id, transaction_reference
            FROM payment_attempts
            WHERE payment_session_id = $1 AND user_id = $2 AND status = 'SUCCEEDED'
            ORDER BY created_at DESC
            LIMIT 1
            `,
            [input.sessionId, alloc.user_id]
          );
          const attempt = attRes.rows[0];
          if (attempt) {
            const simRefund = await input.executeRefund({
              userId: alloc.user_id,
              amountCents: refundable,
              originalTransactionRef: attempt.transaction_reference
            });
            if (simRefund.status !== 'COMPLETED') {
              throw new AppError(
                simRefund.status === 'FAILED'
                  ? 'Simulated cancellation refund failed; session remains active.'
                  : `Unsupported refund status "${String(simRefund.status)}" returned by payment provider.`,
                simRefund.status === 'FAILED' ? 502 : 400,
                'INVALID_REFUND_STATUS'
              );
            }
            pendingSimRefunds.push({
              allocId: alloc.id,
              userId: alloc.user_id,
              attemptId: attempt.id,
              paid,
              refundable,
              transactionReference: simRefund.transactionReference,
              status: 'COMPLETED'
            });
          }
        }
      }

      for (const r of pendingSimRefunds) {
        await client.query(
          `
          INSERT INTO payment_refunds (
            payment_session_id, allocation_id, user_id, payment_attempt_id,
            initiated_by_user_id, amount_cents, reason, status, transaction_reference, is_simulated
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)
          `,
          [
            input.sessionId,
            r.allocId,
            r.userId,
            r.attemptId,
            input.actorUserId,
            r.refundable,
            input.reason || 'Session cancelled after partial payment',
            r.status,
            r.transactionReference
          ]
        );
        await client.query(
          `
          UPDATE payment_allocations
          SET amount_refunded_cents = $2, payment_status = 'REFUNDED', updated_at = now()
          WHERE id = $1
          `,
          [r.allocId, r.paid]
        );
        await client.query(
          `
          INSERT INTO payment_ledger_entries (
            payment_session_id, user_id, payment_attempt_id, event_type,
            amount_cents, transaction_reference, status, notes, is_simulated
          )
          VALUES ($1, $2, $3, 'PAYMENT_REFUNDED', $4, $5, 'REFUNDED', $6, true)
          `,
          [
            input.sessionId,
            r.userId,
            r.attemptId,
            r.refundable,
            r.transactionReference,
            `Auto-refund on session cancellation: ${input.reason}`
          ]
        );
      }

      for (const alloc of allocsRes.rows) {
        const paid = Number(alloc.amount_paid_cents);
        const refunded = Number(alloc.amount_refunded_cents);
        if (paid - refunded <= 0 && ['PENDING', 'FAILED'].includes(alloc.payment_status)) {
          await client.query(
            "UPDATE payment_allocations SET payment_status = 'CANCELLED', updated_at = now() WHERE id = $1",
            [alloc.id]
          );
          await client.query(
            `
            INSERT INTO payment_ledger_entries (
              payment_session_id, user_id, event_type, amount_cents,
              transaction_reference, status, notes, is_simulated
            )
            VALUES ($1, $2, 'PAYMENT_CANCELLED', $3, $4, 'CANCELLED', $5, true)
            `,
            [
              input.sessionId,
              alloc.user_id,
              Number(alloc.amount_owed_cents),
              `CAN-${input.sessionId.slice(0, 6).toUpperCase()}`,
              input.reason || 'Payment session cancelled by host'
            ]
          );
        }
      }

      await client.query(
        "UPDATE payment_sessions SET status = 'CANCELLED', updated_at = now() WHERE id = $1",
        [input.sessionId]
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const updated = await this.getPaymentSession(input.sessionId);
    if (!updated) throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    return updated;
  }

  public async createPaymentReminder(
    input: CreatePaymentReminderInput
  ): Promise<PaymentReminderDto> {
    const client = await this.pool.connect();
    let reminderId = '';
    let reminderCreatedAt: Date | string = new Date();
    let outstanding = 0;

    try {
      await client.query('BEGIN');

      const sessRes = await client.query<{
        status: PaymentSessionStatus;
        expires_at: Date | null;
      }>('SELECT status, expires_at FROM payment_sessions WHERE id = $1 FOR UPDATE', [
        input.sessionId
      ]);
      const sess = sessRes.rows[0];
      if (!sess) {
        throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
      }
      if (NON_EXPIRABLE_PAYMENT_STATUSES.includes(sess.status)) {
        throw new AppError(
          `Reminders cannot be sent while session is ${sess.status}.`,
          409,
          'SESSION_NOT_AWAITING_PAYMENT'
        );
      }
      if (sess.expires_at && sess.expires_at.getTime() <= Date.now()) {
        await this.expireSinglePaymentSessionInTx(client, input.sessionId);
        await client.query('COMMIT');
        throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
      }

      const allocRes = await client.query<{
        amount_owed_cents: string | number;
        amount_paid_cents: string | number;
      }>(
        `
        SELECT amount_owed_cents, amount_paid_cents
        FROM payment_allocations
        WHERE payment_session_id = $1 AND user_id = $2
        LIMIT 1
        `,
        [input.sessionId, input.targetUserId]
      );
      const alloc = allocRes.rows[0];
      if (!alloc) {
        throw new AppError('Participant allocation not found.', 404, 'ALLOCATION_NOT_FOUND');
      }

      outstanding = Math.max(
        0,
        Number(alloc.amount_owed_cents) - Number(alloc.amount_paid_cents)
      );
      if (outstanding <= 0) {
        throw new AppError(
          'Participant has no outstanding balance to remind.',
          400,
          'NO_OUTSTANDING_OBLIGATION'
        );
      }

      const cooldownRes = await client.query<{ created_at: Date }>(
        `
        SELECT created_at
        FROM payment_reminders
        WHERE payment_session_id = $1 AND target_user_id = $2
        ORDER BY created_at DESC
        LIMIT 1
        `,
        [input.sessionId, input.targetUserId]
      );
      const last = cooldownRes.rows[0];
      if (last && Date.now() - last.created_at.getTime() < 60_000) {
        throw new AppError(
          'A reminder was already sent to this participant within the last 60 seconds.',
          429,
          'REMINDER_COOLDOWN_ACTIVE'
        );
      }

      const insRes = await client.query<{
        id: string;
        created_at: Date;
      }>(
        `
        INSERT INTO payment_reminders (
          payment_session_id, target_user_id, sent_by_user_id, outstanding_cents, message, channel
        )
        VALUES ($1, $2, $3, $4, $5, 'IN_APP_ONLY')
        RETURNING id, created_at
        `,
        [input.sessionId, input.targetUserId, input.sentByUserId, outstanding, input.message]
      );
      reminderId = insRes.rows[0].id;
      reminderCreatedAt = insRes.rows[0].created_at;

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const namesRes = await this.pool.query<{
      user_id: string;
      full_name: string;
    }>(
      'SELECT user_id, full_name FROM user_profiles WHERE user_id = ANY($1::uuid[])',
      [[input.targetUserId, input.sentByUserId]]
    );
    const nameMap = new Map(namesRes.rows.map((r) => [r.user_id, r.full_name]));

    return {
      id: reminderId,
      paymentSessionId: input.sessionId,
      targetUserId: input.targetUserId,
      targetUserName: nameMap.get(input.targetUserId) ?? 'Member',
      sentByUserId: input.sentByUserId,
      sentByUserName: nameMap.get(input.sentByUserId) ?? 'Host',
      outstandingCents: outstanding,
      message: input.message,
      channel: 'IN_APP_ONLY',
      createdAt: toIso(reminderCreatedAt)
    };
  }

  public async materializeExpiredSessions(): Promise<{
    expiredPaymentSessions: number;
    closedVotingSessions: number;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const expiredPayRes = await client.query<{ id: string }>(
        `
        UPDATE payment_sessions
        SET status = 'EXPIRED', updated_at = now()
        WHERE status IN ('CREATED', 'ALLOCATED', 'AWAITING_PAYMENT', 'PARTIALLY_PAID')
          AND expires_at IS NOT NULL
          AND expires_at <= now()
        RETURNING id
        `
      );
      if (expiredPayRes.rows.length > 0) {
        const ids = expiredPayRes.rows.map((r) => r.id);
        await client.query(
          `
          UPDATE payment_allocations
          SET payment_status = 'CANCELLED', updated_at = now()
          WHERE payment_session_id = ANY($1::uuid[]) AND payment_status IN ('PENDING', 'FAILED')
          `,
          [ids]
        );
      }

      const closedVoteRes = await client.query<{ id: string }>(
        `
        UPDATE voting_sessions
        SET status = 'CLOSED', closed_at = COALESCE(closed_at, closes_at)
        WHERE status = 'OPEN'
          AND closes_at IS NOT NULL
          AND closes_at <= now()
        RETURNING id
        `
      );

      await client.query('COMMIT');
      return {
        expiredPaymentSessions: expiredPayRes.rows.length,
        closedVotingSessions: closedVoteRes.rows.length
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
