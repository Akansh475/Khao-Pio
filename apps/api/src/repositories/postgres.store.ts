import type pg from 'pg';
import type {
  AuthUserDto,
  GroupDetailDto,
  GroupInvitationDto,
  GroupMemberDto,
  GroupRole,
  GroupSummaryDto,
  InvitationPreviewDto,
  UserProfileDto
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
}
