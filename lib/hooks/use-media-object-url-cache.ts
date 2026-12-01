'use client';

import { useCallback, useEffect, useRef } from 'react';

import { downloadMediaBlob } from '@/lib/api/media';

/**
 * Resolve a protected media asset to an object URL. `version` (e.g. the asset's
 * sha256 + updatedAt) lets callers invalidate a cached URL when the bytes behind
 * a stable media id are regenerated.
 */
export type MediaObjectUrlLoader = (
  mediaId: string,
  version?: string | null,
) => Promise<string | null>;

type VersionedMap<T> = Map<string, Map<string, T>>;

/**
 * Owner-scoped cache of object URLs for media blobs (one instance per classroom).
 *
 * - keyed by mediaId + version: switching scenes or refetching the classroom
 *   reuses the same object URL instead of downloading the bytes again, while a
 *   regenerated asset never serves the stale picture
 * - concurrent requests for the same media share one download
 * - every URL is revoked when the owner unmounts, and a download that lands
 *   after the owner is gone is dropped instead of leaking a URL
 */
export function useMediaObjectUrlCache() {
  const urlsRef = useRef<VersionedMap<string>>(new Map());
  const pendingRef = useRef<VersionedMap<Promise<string | null>>>(new Map());
  const generationRef = useRef(0);

  const clear = useCallback(() => {
    generationRef.current += 1;
    for (const versions of urlsRef.current.values()) {
      for (const url of versions.values()) {
        URL.revokeObjectURL(url);
      }
    }
    urlsRef.current.clear();
    pendingRef.current.clear();
  }, []);

  useEffect(() => clear, [clear]);

  const load = useCallback(
    async (mediaId: string, version: string | null | undefined = '') => {
      const key = version ?? '';
      const cached = urlsRef.current.get(mediaId)?.get(key);
      if (cached) {
        return cached;
      }
      const inflight = pendingRef.current.get(mediaId)?.get(key);
      if (inflight) {
        return inflight;
      }
      const generation = generationRef.current;
      const request: Promise<string | null> = downloadMediaBlob(mediaId)
        .then((blob) => {
          if (generation !== generationRef.current) {
            return null;
          }
          const url = URL.createObjectURL(blob);
          const versions =
            urlsRef.current.get(mediaId) ?? new Map<string, string>();
          for (const [staleVersion, staleUrl] of versions) {
            if (staleVersion !== key) {
              URL.revokeObjectURL(staleUrl);
              versions.delete(staleVersion);
            }
          }
          versions.set(key, url);
          urlsRef.current.set(mediaId, versions);
          return url;
        })
        .catch(() => null)
        .finally(() => {
          pendingRef.current.get(mediaId)?.delete(key);
        });
      const pending =
        pendingRef.current.get(mediaId) ??
        new Map<string, Promise<string | null>>();
      pending.set(key, request);
      pendingRef.current.set(mediaId, pending);
      return request;
    },
    [],
  );

  return { load, clear };
}
