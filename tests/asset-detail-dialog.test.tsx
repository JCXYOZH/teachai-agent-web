import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AssetDetailDialog } from '@/components/knowledge/asset-detail-dialog';
import type { AssetDetail } from '@/lib/api/types';

const libraryApi = vi.hoisted(() => ({ getAssetBlob: vi.fn() }));
vi.mock('@/lib/api/library', () => libraryApi);

const imageAsset: AssetDetail = {
  id: 'asset-image-1',
  filename: '板书.png',
  original_filename: '板书.png',
  extension: '.png',
  media_type: 'image/png',
  size_bytes: 2048,
  page_count: 1,
  char_count: 8,
  extraction_status: 'ready',
  course_id: null,
  course_title: null,
  folder_id: null,
  folder_name: null,
  excerpt: null,
  download_url: '',
  created_at: '2026-12-10T00:00:00Z',
  updated_at: '2026-12-10T00:00:00Z',
  extraction_error: null,
  truncated: false,
  text_preview: '极限与连续',
  sections: [
    {
      locator: {
        kind: 'image',
        index: 1,
        label: 'OCR 第 1 行',
        confidence: 0.98,
        box: [[0, 0], [10, 0], [10, 5], [0, 5]],
      },
      text: '极限与连续',
      char_count: 5,
    },
  ],
};

beforeEach(() => {
  libraryApi.getAssetBlob.mockReset();
  libraryApi.getAssetBlob.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:image-preview'),
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AssetDetailDialog image OCR', () => {
  it('loads an authenticated image preview and shows OCR metadata', async () => {
    const { unmount } = render(
      <AssetDetailDialog
        open
        asset={imageAsset}
        loading={false}
        error={false}
        onClose={() => undefined}
        onDownload={() => undefined}
      />,
    );

    expect(await screen.findByRole('img', { name: '板书.png' })).toHaveAttribute(
      'src',
      'blob:image-preview',
    );
    expect(libraryApi.getAssetBlob).toHaveBeenCalledWith('asset-image-1');
    expect(screen.getByText('OCR 完成')).toBeInTheDocument();
    expect(screen.getByText(/98%/)).toBeInTheDocument();

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:image-preview');
  });
});
