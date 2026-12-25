import { useEffect, useState } from 'react';
import type { SavedPreviewSummary } from '@/types';

interface UserEventItem {
  id: string;
  tool: string;
  provider: string;
  ok: boolean;
  createdAt: string;
}

export function useDashboardData(uid: string | undefined, expireSession: () => void) {
  const [previews, setPreviews] = useState<SavedPreviewSummary[]>([]);
  const [events, setEvents] = useState<UserEventItem[]>([]);
  const [previewsError, setPreviewsError] = useState('');
  const [activityError, setActivityError] = useState('');
  const [loadingPreviews, setLoadingPreviews] = useState(true);
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!uid) return;
    const controller = new AbortController();
    const options = { cache: 'no-store', signal: controller.signal } as const;

    async function loadList<T>(
      url: string,
      key: string,
      setItems: (items: T[]) => void,
      setError: (message: string) => void,
      setLoading: (loading: boolean) => void,
      errorMessage: string
    ) {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(url, options);
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          expireSession();
          return;
        }
        if (!response.ok) throw new Error('Workspace request failed');
        const payload = (await response.json()) as Record<string, unknown>;
        const items = payload?.[key];
        if (!Array.isArray(items)) throw new Error('Invalid workspace response');
        if (!controller.signal.aborted) setItems(items as T[]);
      } catch {
        if (!controller.signal.aborted) setError(errorMessage);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadList(
      '/api/previews',
      'previews',
      setPreviews,
      setPreviewsError,
      setLoadingPreviews,
      'Could not load saved previews.'
    );
    void loadList(
      '/api/account/activity',
      'events',
      setEvents,
      setActivityError,
      setLoadingActivity,
      'Could not load recent activity.'
    );
    return () => controller.abort();
  }, [uid, reload, expireSession]);

  const retry = () => setReload((count) => count + 1);
  const removePreview = (id: string) =>
    setPreviews((items) => items.filter((preview) => preview.id !== id));

  return {
    previews,
    events,
    previewsError,
    activityError,
    loadingPreviews,
    loadingActivity,
    retry,
    removePreview,
  };
}
