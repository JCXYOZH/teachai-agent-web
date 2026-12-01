import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SlideStage } from '@/components/classroom/slide-stage';
import { downloadMediaBlob } from '@/lib/api/media';
import { generateSceneIllustration } from '@/lib/api/images';
import { useMediaObjectUrlCache } from '@/lib/hooks/use-media-object-url-cache';
import type {
  ClassroomIllustration,
  ClassroomSlideCanvas,
} from '@/lib/api/types';
import { useAuthStore } from '@/lib/stores/auth-store';

vi.mock('@/lib/api/media', () => ({
  downloadMediaBlob: vi.fn(),
}));

vi.mock('next/image', () => ({
  default: ({
    fill,
    unoptimized,
    sizes,
    priority,
    ...props
  }: Record<string, unknown>) => <img {...props} />,
}));

const canvas: ClassroomSlideCanvas = {
  id: 'scene-1',
  viewportSize: 1280,
  viewportRatio: 0.5625,
  elements: [
    {
      id: 'scene-1-title',
      type: 'text',
      textType: 'title',
      content: '<p>认识神经网络</p>',
      left: 90,
      top: 112,
      width: 1100,
      height: 150,
    },
    {
      id: 'scene-1-bullet-1',
      type: 'text',
      textType: 'content',
      content: '<p>输入、权重与激活函数</p>',
      left: 90,
      top: 300,
      width: 1100,
      height: 80,
    },
  ],
};

const illustration: ClassroomIllustration = {
  mediaId: 'media-image-1',
  format: 'webp',
  mimeType: 'image/webp',
  width: 1600,
  height: 900,
  providerId: 'qwen',
  model: 'qwen-image-3.0',
  sha256: 'a'.repeat(64),
  updatedAt: '2026-10-30T12:00:00+00:00',
  alt: '神经网络的深墨绿教学插画',
};

function sequentialBlobUrls() {
  let counter = 0;
  const createObjectUrl = vi.fn(() => `blob:illustration-${(counter += 1)}`);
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

function IllustrationHarness({
  value = illustration,
  hiddenElementIds,
}: {
  value?: ClassroomIllustration | null;
  hiddenElementIds?: string[];
} = {}) {
  const { load } = useMediaObjectUrlCache();
  return (
    <SlideStage
      canvas={canvas}
      illustration={value}
      loadIllustration={load}
      hiddenElementIds={hiddenElementIds}
    />
  );
}

function stubBlobUrl() {
  const createObjectUrl = vi.fn(() => 'blob:illustration-preview');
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

function jsonResponse(payload: unknown): Response {
  return {
    ok: true,
    status: 202,
    headers: { get: () => 'application/json' },
    json: async () => payload,
  } as unknown as Response;
}

describe('SlideStage illustration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    useAuthStore.getState().clearSession();
  });

  it('loads the protected image once and renders the accessible mobile artwork', async () => {
    const createObjectUrl = vi.fn(() => 'blob:illustration-preview');
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectUrl,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectUrl,
    });
    vi.mocked(downloadMediaBlob).mockResolvedValue(
      new Blob(['image'], { type: 'image/webp' }),
    );

    render(<IllustrationHarness />);

    expect(
      await screen.findByAltText('神经网络的深墨绿教学插画'),
    ).toHaveAttribute('src', 'blob:illustration-preview');
    expect(downloadMediaBlob).toHaveBeenCalledWith('media-image-1');
    expect(downloadMediaBlob).toHaveBeenCalledTimes(1);
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
  });

  it('reuses the classroom-level object URL across scene switches and releases it on unmount', async () => {
    const { createObjectUrl, revokeObjectUrl } = sequentialBlobUrls();
    vi.mocked(downloadMediaBlob).mockResolvedValue(
      new Blob(['image'], { type: 'image/webp' }),
    );

    function Classroom() {
      const { load } = useMediaObjectUrlCache();
      const [sceneId, setSceneId] = useState('scene-1');
      return (
        <>
          <button
            type='button'
            onClick={() => setSceneId(sceneId === 'scene-1' ? 'scene-2' : 'scene-1')}
          >
            switch scene
          </button>
          {sceneId === 'scene-1' ? (
            <SlideStage
              canvas={canvas}
              illustration={illustration}
              loadIllustration={load}
            />
          ) : (
            <SlideStage canvas={canvas} illustration={null} loadIllustration={load} />
          )}
        </>
      );
    }

    const { unmount } = render(<Classroom />);
    expect(await screen.findByAltText('神经网络的深墨绿教学插画')).toHaveAttribute(
      'src',
      'blob:illustration-1',
    );

    fireEvent.click(screen.getByRole('button', { name: 'switch scene' }));
    expect(screen.queryByAltText('神经网络的深墨绿教学插画')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'switch scene' }));
    expect(await screen.findByAltText('神经网络的深墨绿教学插画')).toHaveAttribute(
      'src',
      'blob:illustration-1',
    );
    expect(downloadMediaBlob).toHaveBeenCalledTimes(1);
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).not.toHaveBeenCalled();

    unmount();
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:illustration-1');
  });

  it('downloads a fresh blob and revokes the stale URL after regeneration', async () => {
    const { createObjectUrl, revokeObjectUrl } = sequentialBlobUrls();
    vi.mocked(downloadMediaBlob).mockResolvedValue(
      new Blob(['image'], { type: 'image/webp' }),
    );

    const { rerender } = render(<IllustrationHarness />);
    expect(await screen.findByAltText('神经网络的深墨绿教学插画')).toHaveAttribute(
      'src',
      'blob:illustration-1',
    );

    rerender(
      <IllustrationHarness
        value={{
          ...illustration,
          sha256: 'b'.repeat(64),
          updatedAt: '2026-10-30T13:00:00+00:00',
        }}
      />,
    );

    await waitFor(() =>
      expect(screen.getByAltText('神经网络的深墨绿教学插画')).toHaveAttribute(
        'src',
        'blob:illustration-2',
      ),
    );
    expect(downloadMediaBlob).toHaveBeenCalledTimes(2);
    expect(createObjectUrl).toHaveBeenCalledTimes(2);
    expect(revokeObjectUrl).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:illustration-1');
  });
});

describe('SlideStage mobile playback', () => {
  it('applies reveal visibility to the mobile bullet list', () => {
    const { container } = render(
      <IllustrationHarness value={null} hiddenElementIds={['scene-1-bullet-1']} />,
    );

    const mobileBullet = container.querySelector('li');
    expect(mobileBullet).not.toBeNull();
    expect(mobileBullet).toHaveClass('opacity-0');
    expect(mobileBullet).toHaveAttribute('aria-hidden', 'true');
  });
  it('shows the quality score and flags low-quality artwork', async () => {
    stubBlobUrl();
    vi.mocked(downloadMediaBlob).mockResolvedValue(
      new Blob(['image'], { type: 'image/webp' }),
    );

    render(
      <IllustrationHarness
        value={{ ...illustration, quality: { score: 34, status: 'low' } }}
      />,
    );

    expect(await screen.findByText(/Q34/)).toBeInTheDocument();
    expect(screen.getByText('Low quality')).toBeInTheDocument();
  });

  it('shows the score without a warning when the artwork passes', async () => {
    stubBlobUrl();
    vi.mocked(downloadMediaBlob).mockResolvedValue(
      new Blob(['image'], { type: 'image/webp' }),
    );

    render(
      <IllustrationHarness
        value={{ ...illustration, quality: { score: 91, status: 'ok' } }}
      />,
    );

    expect(await screen.findByText(/Q91/)).toBeInTheDocument();
    expect(screen.queryByText('Low quality')).not.toBeInTheDocument();
  });

});

describe('generateSceneIllustration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    useAuthStore.getState().clearSession();
  });

  it('posts the regeneration flag to the scene illustration endpoint', async () => {
    useAuthStore.setState({ accessToken: 'image-access-token' });
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        id: 'job-1',
        kind: 'image',
        status: 'queued',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await generateSceneIllustration('course-1', 'scene-1', {
      regenerate: true,
      instructions: '保留左侧文字安全区',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/courses/course-1/classroom/scenes/scene-1/illustration',
      ),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          regenerate: true,
          instructions: '保留左侧文字安全区',
        }),
      }),
    );
  });
});
