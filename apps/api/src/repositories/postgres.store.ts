import type pg from 'pg';
import type {
  AuthUserDto,
  DietaryStyle,
  DiningCostEstimateDto,
  DiningHandoffStatus,
  DiningPlanDto,
  DiningPlanStatus,
  DiningShortlistItemDto,
  GroupDetailDto,
  GroupInvitationDto,
  GroupMemberDto,
  GroupPreferenceSummaryDto,
  GroupRole,
  GroupSummaryDto,
  InvitationPreviewDto,
  MemberGroupPreferenceDto,
  RecommendationEcosystem,
  RecommendationGenerationMode,
  RecommendationItemDto,
  RecommendationSessionDto,
  RestaurantDto,
  RestaurantProviderMetaDto,
  UpdateDiningPlanPayload,
  UpdateMemberPreferencePayload,
  UserProfileDto,
  VotingOptionDto,
  VotingSessionDto,
  VotingSessionStatus
} from '@squadchoice/shared';
import { AppError } from '../utils/apiResponse.js';
import {
  deriveDiningVotingState,
  inferDietaryStyleFromProfile,
  type CreateDiningPlanInput,
  type CreateGroupInput,
  type CreateInvitationInput,
  type CreateRecommendationSessionInput,
  type CreateUserInput,
  type CreateVotingSessionInput,
  type DataStore,
  type GroupPreferencesContext,
  type LinkDiningVotingSessionInput,
  type MembershipRecord,
  type RecordDiningHandoffInput,
  type SaveDiningShortlistInput,
  type StoredUserWithHash,
  type UpdateGroupInput,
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
    const result = await this.pool.query(
      `
      DELETE FROM group_memberships
      WHERE group_id = $1 AND user_id = $2 AND role = 'MEMBER'
      `,
      [groupId, targetUserId]
    );
    return (result.rowCount ?? 0) > 0;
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

    const members: MemberGroupPreferenceDto[] = rowsRes.rows.map((row) => {
      const hasCustom = Boolean(row.pref_id);
      if (hasCustom) {
        return {
          groupId,
          userId: row.user_id,
          fullName: row.full_name,
          avatarUrl: row.avatar_url,
          role: row.role,
          preferredCuisines: row.preferred_cuisines ?? [],
          dietaryStyle: row.dietary_style ?? 'omnivore',
          dietaryRestrictions: row.dietary_restrictions ?? [],
          foodAllergies: row.food_allergies ?? [],
          maxIndividualBudget: toNumberOrNull(row.max_individual_budget),
          preferredFoodCategories: row.preferred_food_categories ?? [],
          dislikedIngredients: row.disliked_ingredients ?? [],
          ambiencePreferences: row.ambience_preferences ?? [],
          additionalNotes: row.additional_notes ?? '',
          hasCustomGroupPreferences: true,
          updatedAt: toIso(row.pref_updated_at ?? row.profile_updated_at)
        };
      }

      const profileDietary = row.profile_dietary_preferences ?? [];
      return {
        groupId,
        userId: row.user_id,
        fullName: row.full_name,
        avatarUrl: row.avatar_url,
        role: row.role,
        preferredCuisines: row.profile_favourite_cuisines ?? [],
        dietaryStyle: inferDietaryStyleFromProfile(profileDietary),
        dietaryRestrictions: profileDietary.filter(
          (d) => !['vegan', 'vegetarian', 'pescatarian', 'eggetarian', 'omnivore'].includes(d.toLowerCase())
        ),
        foodAllergies: row.profile_food_restrictions ?? [],
        maxIndividualBudget: toNumberOrNull(row.food_budget),
        preferredFoodCategories: [],
        dislikedIngredients: [],
        ambiencePreferences: [],
        additionalNotes: '',
        hasCustomGroupPreferences: false,
        updatedAt: toIso(row.profile_updated_at)
      };
    });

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
        input.preferredCuisines,
        input.dietaryStyle,
        input.dietaryRestrictions,
        input.foodAllergies,
        input.maxIndividualBudget,
        input.preferredFoodCategories,
        input.dislikedIngredients,
        input.ambiencePreferences,
        input.additionalNotes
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

      if (
        session.status === 'CLOSED' ||
        (session.closes_at && session.closes_at.getTime() <= Date.now())
      ) {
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
      SET status = 'CLOSED', closed_at = COALESCE(closed_at, now())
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

      if (derived.selectedShortlistItemId && !row.selected_shortlist_item_id) {
        await this.pool.query(
          `
          UPDATE dining_plans
          SET selected_shortlist_item_id = $2, status = $3, updated_at = now()
          WHERE id = $1
          `,
          [row.id, derived.selectedShortlistItemId, derived.status]
        );
      }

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
}
