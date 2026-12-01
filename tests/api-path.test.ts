import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiPath } from '@/lib/api/client';
import { getAsset } from '@/lib/api/library';
import { useAuthStore } from '@/lib/stores/auth-store';

function jsonResponse(payload: unknown): Response {
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => payload,
  } as unknown as Response;
}

describe('apiPath', () => {
  it('percent-encodes every segment and keeps plain ids readable', () => {
    expect(apiPath('assets', 'a/b c?d#e')).toBe('/assets/a%2Fb%20c%3Fd%23e');
    expect(apiPath('courses', 'course-1', 'classroom')).toBe(
      '/courses/course-1/classroom',
    );
  });
});

describe('library api paths', () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    vi.unstubAllGlobals();
  });

  it('encodes asset ids that contain reserved url characters', async () => {
    useAuthStore.setState({ accessToken: 'test-access-token' });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}));
    vi.stubGlobal('fetch', fetchMock);

    await getAsset('asset id/1');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/assets/asset%20id%2F1'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
