import type {
  ApiResponse,
  AuthSessionDto,
  CastVotePayload,
  CreateGroupPayload,
  CreateInvitationPayload,
  CreateVotingSessionPayload,
  GenerateRecommendationsPayload,
  GroupDetailDto,
  GroupInvitationDto,
  GroupPreferenceSummaryDto,
  GroupSummaryDto,
  HealthCheckData,
  InvitationPreviewDto,
  JoinGroupPayload,
  LoginPayload,
  MemberGroupPreferenceDto,
  PlatformMetaData,
  RecommendationSessionDto,
  RegisterPayload,
  UpdateGroupPayload,
  UpdateMemberPreferencePayload,
  UpdateProfilePayload,
  VotingSessionDto
} from '@squadchoice/shared';
import { webEnv } from '../config/env';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

async function fetchJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = webEnv.apiBaseUrl.replace(/\/$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const headers: Record<string, string> = {
    Accept: 'application/json'
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl}${normalizedPath}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal
  });

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || !payload.success || payload.data === null) {
    const message =
      payload?.error?.message || `API request failed with status ${response.status}`;
    const code = payload?.error?.code || 'API_ERROR';
    throw new ApiClientError(message, response.status, code, payload?.error?.details);
  }

  return payload.data;
}

export const apiClient = {
  getHealth(signal?: AbortSignal): Promise<HealthCheckData> {
    return fetchJson<HealthCheckData>('/health', { signal });
  },
  getMeta(signal?: AbortSignal): Promise<PlatformMetaData> {
    return fetchJson<PlatformMetaData>('/meta', { signal });
  },
  auth: {
    register(payload: RegisterPayload): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/auth/register', { method: 'POST', body: payload });
    },
    login(payload: LoginPayload): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/auth/login', { method: 'POST', body: payload });
    },
    logout(): Promise<{ loggedOut: boolean }> {
      return fetchJson<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' });
    },
    me(signal?: AbortSignal): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/auth/me', { signal });
    }
  },
  users: {
    getMe(signal?: AbortSignal): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/users/me', { signal });
    },
    updateMe(payload: UpdateProfilePayload): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/users/me', { method: 'PATCH', body: payload });
    }
  },
  groups: {
    list(signal?: AbortSignal): Promise<{ groups: GroupSummaryDto[] }> {
      return fetchJson<{ groups: GroupSummaryDto[] }>('/groups', { signal });
    },
    getDetail(groupId: string, signal?: AbortSignal): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>(`/groups/${groupId}`, { signal });
    },
    create(payload: CreateGroupPayload): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>('/groups', { method: 'POST', body: payload });
    },
    update(groupId: string, payload: UpdateGroupPayload): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>(`/groups/${groupId}`, {
        method: 'PATCH',
        body: payload
      });
    },
    delete(groupId: string): Promise<{ deleted: boolean }> {
      return fetchJson<{ deleted: boolean }>(`/groups/${groupId}`, { method: 'DELETE' });
    },
    join(payload: JoinGroupPayload): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>('/groups/join', {
        method: 'POST',
        body: payload
      });
    },
    leave(groupId: string): Promise<{ left: boolean; groupDeleted: boolean }> {
      return fetchJson<{ left: boolean; groupDeleted: boolean }>(`/groups/${groupId}/leave`, {
        method: 'POST'
      });
    },
    removeMember(groupId: string, memberUserId: string): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>(
        `/groups/${groupId}/members/${memberUserId}`,
        { method: 'DELETE' }
      );
    },
    createInvitation(
      groupId: string,
      payload: CreateInvitationPayload = {}
    ): Promise<{ invitation: GroupInvitationDto }> {
      return fetchJson<{ invitation: GroupInvitationDto }>(
        `/groups/${groupId}/invitations`,
        { method: 'POST', body: payload }
      );
    },
    revokeInvitation(
      groupId: string,
      invitationId: string
    ): Promise<{ invitation: GroupInvitationDto }> {
      return fetchJson<{ invitation: GroupInvitationDto }>(
        `/groups/${groupId}/invitations/${invitationId}/revoke`,
        { method: 'PATCH' }
      );
    }
  },
  invitations: {
    preview(code: string, signal?: AbortSignal): Promise<{ invitation: InvitationPreviewDto }> {
      return fetchJson<{ invitation: InvitationPreviewDto }>(
        `/invitations/${encodeURIComponent(code)}`,
        { signal }
      );
    }
  },
  squadAi: {
    getPreferences(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ summary: GroupPreferenceSummaryDto }> {
      return fetchJson<{ summary: GroupPreferenceSummaryDto }>(
        `/groups/${groupId}/preferences`,
        { signal }
      );
    },
    updateMyPreferences(
      groupId: string,
      payload: UpdateMemberPreferencePayload
    ): Promise<{
      preference: MemberGroupPreferenceDto;
      summary: GroupPreferenceSummaryDto;
    }> {
      return fetchJson<{
        preference: MemberGroupPreferenceDto;
        summary: GroupPreferenceSummaryDto;
      }>(`/groups/${groupId}/preferences/me`, {
        method: 'PUT',
        body: payload
      });
    },
    listRecommendations(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ sessions: RecommendationSessionDto[] }> {
      return fetchJson<{ sessions: RecommendationSessionDto[] }>(
        `/groups/${groupId}/recommendations`,
        { signal }
      );
    },
    generateRecommendations(
      groupId: string,
      payload: GenerateRecommendationsPayload = {}
    ): Promise<{ session: RecommendationSessionDto }> {
      return fetchJson<{ session: RecommendationSessionDto }>(
        `/groups/${groupId}/recommendations`,
        { method: 'POST', body: payload }
      );
    },
    getRecommendationSession(
      groupId: string,
      sessionId: string,
      signal?: AbortSignal
    ): Promise<{ session: RecommendationSessionDto }> {
      return fetchJson<{ session: RecommendationSessionDto }>(
        `/groups/${groupId}/recommendations/${sessionId}`,
        { signal }
      );
    }
  },
  voting: {
    list(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ sessions: VotingSessionDto[] }> {
      return fetchJson<{ sessions: VotingSessionDto[] }>(`/groups/${groupId}/voting`, {
        signal
      });
    },
    create(
      groupId: string,
      payload: CreateVotingSessionPayload
    ): Promise<{ session: VotingSessionDto }> {
      return fetchJson<{ session: VotingSessionDto }>(`/groups/${groupId}/voting`, {
        method: 'POST',
        body: payload
      });
    },
    getSession(
      groupId: string,
      votingSessionId: string,
      signal?: AbortSignal
    ): Promise<{ session: VotingSessionDto }> {
      return fetchJson<{ session: VotingSessionDto }>(
        `/groups/${groupId}/voting/${votingSessionId}`,
        { signal }
      );
    },
    castVote(
      groupId: string,
      votingSessionId: string,
      payload: CastVotePayload
    ): Promise<{ session: VotingSessionDto }> {
      return fetchJson<{ session: VotingSessionDto }>(
        `/groups/${groupId}/voting/${votingSessionId}/vote`,
        { method: 'POST', body: payload }
      );
    },
    close(
      groupId: string,
      votingSessionId: string
    ): Promise<{ session: VotingSessionDto }> {
      return fetchJson<{ session: VotingSessionDto }>(
        `/groups/${groupId}/voting/${votingSessionId}/close`,
        { method: 'POST' }
      );
    }
  }
};
