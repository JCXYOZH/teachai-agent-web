import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AssetList } from '@/components/knowledge/asset-list';
import type { Asset, AssetListResponse } from '@/lib/api/types';
import {
  ASSET_PAGE_SIZE,
  useKnowledgeWorkspace,
} from '@/lib/hooks/use-knowledge-workspace';

const libraryApi = vi.hoisted(() => ({
  listAssets: vi.fn(),
  listCourses: vi.fn(),
  listFolders: vi.fn(),
  getAsset: vi.fn(),
  uploadAsset: vi.fn(),
  deleteAsset: vi.fn(),
  downloadAsset: vi.fn(),
}));

const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
);

vi.mock('@/lib/api/library', () => libraryApi);
vi.mock('sonner', () => ({ toast }));

const asset: Asset = {
  id: 'asset-1',
  filename: '课程讲义.pdf',
  original_filename: '讲义.pdf',
  extension: 'pdf',
  media_type: 'application/pdf',
  size_bytes: 2048,
  page_count: 12,
  char_count: 3000,
  extraction_status: 'ready',
  course_id: null,
  course_title: null,
  folder_id: null,
  folder_name: null,
  excerpt: null,
  download_url: '',
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
};

function makeAssets(count: number): Asset[] {
  return Array.from({ length: count }, (_, index) => ({
    ...asset,
    id: `asset-${index + 1}`,
    filename: `讲义-${index + 1}.pdf`,
  }));
}

function page(items: Asset[], total: number, offset: number): AssetListResponse {
  return { items, total, limit: ASSET_PAGE_SIZE, offset };
}

type ListProps = Parameters<typeof AssetList>[0];

function renderList(props: Partial<ListProps> = {}) {
  const handlers = {
    onRetry: vi.fn(),
    onLoadMore: vi.fn(),
    onPreview: vi.fn(),
    onDownload: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
  };
  render(
    <AssetList
      assets={[]}
      total={0}
      isSearchActive={false}
      isLoading={false}
      isError={false}
      hasMore={false}
      isLoadingMore={false}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

describe('AssetList pagination', () => {
  it('offers load more with the remaining count', () => {
    const handlers = renderList({ assets: makeAssets(100), total: 250, hasMore: true });

    expect(screen.getByText('已展示 100 份，共 250 份')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '加载更多' }));
    expect(handlers.onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('disables the button while the next page is loading', () => {
    renderList({ assets: makeAssets(100), total: 250, hasMore: true, isLoadingMore: true });

    const button = screen.getByRole('button', { name: '加载中…' });
    expect(button).toBeDisabled();
  });

  it('hides the footer once every page is loaded', () => {
    renderList({ assets: makeAssets(3), total: 3 });

    expect(screen.queryByRole('button', { name: '加载更多' })).not.toBeInTheDocument();
    expect(screen.queryByText(/已展示/)).not.toBeInTheDocument();
  });

  it('keeps loaded rows and offers a retry when loading more fails', () => {
    const handlers = renderList({ assets: makeAssets(2), total: 5, isError: true });

    expect(screen.getByRole('button', { name: '讲义-1.pdf' })).toBeInTheDocument();
    expect(screen.getByText(/后续素材加载失败/)).toBeInTheDocument();
    expect(screen.queryByText('素材加载失败，请检查后端服务。')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重试加载更多' }));
    expect(handlers.onLoadMore).toHaveBeenCalledTimes(1);
    expect(handlers.onRetry).not.toHaveBeenCalled();
  });

  it('shows the full error state only when the first page fails', () => {
    const handlers = renderList({ assets: [], total: 0, isError: true });

    expect(screen.getByText('素材加载失败，请检查后端服务。')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }));
    expect(handlers.onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('useKnowledgeWorkspace pagination', () => {
  function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }

  beforeEach(() => {
    libraryApi.listFolders.mockResolvedValue([]);
    libraryApi.listCourses.mockResolvedValue({
      items: [],
      total: 0,
      limit: 100,
      offset: 0,
    });
  });

  it('pages through assets with offset and dedupes rows that shift between pages', async () => {
    const assets = makeAssets(4);
    let resolveSecond: (value: AssetListResponse) => void = () => undefined;
    libraryApi.listAssets
      .mockResolvedValueOnce(page(assets.slice(0, 2), 4, 0))
      .mockReturnValueOnce(
        new Promise<AssetListResponse>((resolve) => {
          resolveSecond = resolve;
        }),
      );

    const { result } = renderHook(() => useKnowledgeWorkspace(), { wrapper });

    await waitFor(() => expect(result.current.assets).toHaveLength(2));
    expect(libraryApi.listAssets).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: ASSET_PAGE_SIZE, offset: 0 }),
    );
    expect(result.current.total).toBe(4);
    expect(result.current.hasMoreAssets).toBe(true);

    act(() => {
      result.current.loadMoreAssets();
      result.current.loadMoreAssets();
    });
    expect(libraryApi.listAssets).toHaveBeenCalledTimes(2);
    expect(libraryApi.listAssets).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 2 }),
    );

    // 第二页重复带回了第一页最后一条，拼接后应去重。
    await act(async () => {
      resolveSecond(page([assets[1], assets[2], assets[3]], 4, 2));
    });

    await waitFor(() => expect(result.current.assets).toHaveLength(4));
    expect(result.current.assets.map((item) => item.id)).toEqual([
      'asset-1',
      'asset-2',
      'asset-3',
      'asset-4',
    ]);
    expect(result.current.hasMoreAssets).toBe(false);
    expect(result.current.isLoadingMoreAssets).toBe(false);
  });

  it('does not fetch an extra page when the first page is already complete', async () => {
    libraryApi.listAssets.mockResolvedValue(page(makeAssets(2), 2, 0));

    const { result } = renderHook(() => useKnowledgeWorkspace(), { wrapper });

    await waitFor(() => expect(result.current.assets).toHaveLength(2));
    expect(result.current.hasMoreAssets).toBe(false);

    act(() => {
      result.current.loadMoreAssets();
    });
    expect(libraryApi.listAssets).toHaveBeenCalledTimes(1);
  });
});
