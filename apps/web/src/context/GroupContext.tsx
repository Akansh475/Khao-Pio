import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import type { GroupSummaryDto } from '@squadchoice/shared';
import { apiClient, ApiClientError } from '../services/apiClient';
import {
  readStoredActiveGroupId,
  writeStoredActiveGroupId
} from '../utils/navigation';
import { useAuth } from './AuthContext';

interface GroupContextValue {
  groups: GroupSummaryDto[];
  activeGroupId: string | null;
  activeGroup: GroupSummaryDto | null;
  loadingGroups: boolean;
  groupsError: string | null;
  setActiveGroupId: (groupId: string | null) => void;
  refreshGroups: (signal?: AbortSignal) => Promise<GroupSummaryDto[]>;
}

const GroupContext = createContext<GroupContextValue | null>(null);

export function ActiveGroupProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [groups, setGroups] = useState<GroupSummaryDto[]>([]);
  const [activeGroupId, setActiveGroupIdState] = useState<string | null>(() =>
    readStoredActiveGroupId()
  );
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);

  const setActiveGroupId = useCallback((groupId: string | null) => {
    const normalized = groupId && groupId.trim().length > 0 ? groupId.trim() : null;
    setActiveGroupIdState(normalized);
    writeStoredActiveGroupId(normalized);
  }, []);

  const refreshGroups = useCallback(
    async (signal?: AbortSignal): Promise<GroupSummaryDto[]> => {
      if (status !== 'authenticated') {
        setGroups([]);
        return [];
      }
      setLoadingGroups(true);
      setGroupsError(null);
      try {
        const res = await apiClient.groups.list(signal);
        const list = Array.isArray(res?.groups) ? res.groups : [];
        setGroups(list);

        if (Array.isArray(res?.groups)) {
          setActiveGroupIdState((prev) => {
            if (prev && list.some((g) => g.id === prev)) {
              return prev;
            }
            const next = list[0]?.id ?? null;
            writeStoredActiveGroupId(next);
            return next;
          });
        }
        return list;
      } catch (err) {
        if (signal?.aborted) return [];
        setGroupsError(
          err instanceof ApiClientError ? err.message : 'Unable to load groups.'
        );
        return [];
      } finally {
        if (!signal?.aborted) {
          setLoadingGroups(false);
        }
      }
    },
    [status]
  );

  useEffect(() => {
    if (status === 'unauthenticated') {
      setGroups([]);
      setGroupsError(null);
      setActiveGroupId(null);
      return;
    }
    if (status !== 'authenticated') return;

    const controller = new AbortController();
    void refreshGroups(controller.signal);
    return () => controller.abort();
  }, [status, refreshGroups, setActiveGroupId]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? null,
    [groups, activeGroupId]
  );

  return (
    <GroupContext.Provider
      value={{
        groups,
        activeGroupId,
        activeGroup,
        loadingGroups,
        groupsError,
        setActiveGroupId,
        refreshGroups
      }}
    >
      {children}
    </GroupContext.Provider>
  );
}

export function useActiveGroup(): GroupContextValue {
  const context = useContext(GroupContext);
  if (!context) {
    throw new Error('useActiveGroup must be used inside an ActiveGroupProvider.');
  }
  return context;
}
