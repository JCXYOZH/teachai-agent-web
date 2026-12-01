import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { downloadMediaBlob } from '@/lib/api/media';
import { useMediaObjectUrlCache } from '@/lib/hooks/use-media-object-url-cache';

vi.mock('@/lib/api/media', () => ({
  downloadMediaBlob: vi.fn(),
}));

function stubBlobUrls() {
  let counter = 0;
  const createObjectUrl = vi.fn(() => `blob:media-${(counter += 1)}`);
  const revokeObjectUrl = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: createObjectUrl,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: revokeObjectUrl,
  });
  return { createObjectUrl, revokeObjectUrl };
}

async function loadUrl(
  load: ReturnType<typeof useMediaObjectUrlCache>['load'],
  mediaId: string,
  version?: string,
): Promise<string | null> {
  let url: string | null = null;
  await act(async () => {
    url = await load(mediaId, version);
  });
  return url;
}

describe('useMediaObjectUrlCache', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shares one download between concurrent callers and revokes on unmount', async () => {
    const { revokeObjectUrl } = stubBlobUrls();
    vi.mocked(downloadMediaBlob).mockResolvedValue(new Blob(['audio']));

    const { result, unmount } = renderHook(() => useMediaObjectUrlCache());
    const first = result.current.load('media-1');
    const second = result.current.load('media-1');

    await expect(first).resolves.toBe('blob:media-1');
    await expect(second).resolves.toBe('blob:media-1');
    expect(downloadMediaBlob).toHaveBeenCalledTimes(1);

    await expect(await loadUrl(result.current.load, 'media-1')).toBe('blob:media-1');
    expect(downloadMediaBlob).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).not.toHaveBeenCalled();

    unmount();
    expect(revokeObjectUrl).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:media-1');
  });

  it('drops a download that lands after the owner cleared the cache', async () => {
    const { createObjectUrl } = stubBlobUrls();
    let resolveDownload: (blob: Blob) => void = () => undefined;
    vi.mocked(downloadMediaBlob).mockReturnValue(
      new Promise<Blob>((resolve) => {
        resolveDownload = resolve;
      }),
    );

    const { result } = renderHook(() => useMediaObjectUrlCache());
    const pending = result.current.load('media-2', 'v1');
    result.current.clear();
    resolveDownload(new Blob(['late']));

    await expect(pending).resolves.toBeNull();
    expect(createObjectUrl).not.toHaveBeenCalled();
  });

  it('revokes a superseded version of the same media and reloads it on demand', async () => {
    const { revokeObjectUrl } = stubBlobUrls();
    vi.mocked(downloadMediaBlob).mockResolvedValue(new Blob(['image']));
    const { result } = renderHook(() => useMediaObjectUrlCache());

    await expect(await loadUrl(result.current.load, 'media-3', 'v1')).toBe('blob:media-1');
    await expect(await loadUrl(result.current.load, 'media-3', 'v2')).toBe('blob:media-2');

    expect(revokeObjectUrl).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:media-1');

    await expect(await loadUrl(result.current.load, 'media-3', 'v1')).toBe('blob:media-3');
    expect(downloadMediaBlob).toHaveBeenCalledTimes(3);
  });

  it('returns null instead of throwing when the download fails', async () => {
    stubBlobUrls();
    vi.mocked(downloadMediaBlob).mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useMediaObjectUrlCache());
    await expect(await loadUrl(result.current.load, 'media-4')).toBeNull();

    vi.mocked(downloadMediaBlob).mockResolvedValue(new Blob(['audio']));
    await expect(await loadUrl(result.current.load, 'media-4')).toBe('blob:media-1');
  });
});
