'use client';

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useRef, useState, type DragEvent } from 'react';
import { toast } from 'sonner';

import {
  deleteAsset,
  downloadAsset,
  getAsset,
  listAssets,
  listCourses,
  listFolders,
  uploadAsset,
} from '@/lib/api/library';
import type { Asset } from '@/lib/api/types';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { ApiError } from '@/lib/api/client';
import { MAX_UPLOAD_BYTES, isOversizedFile, isSupportedFile } from '@/lib/utils/asset-files';
import { errorMessage } from '@/lib/utils/errors';
import { formatBytes } from '@/lib/utils/format';

/** 素材书架每页条数；后端上限为 100，超出部分通过「加载更多」按 offset 翻页。 */
export const ASSET_PAGE_SIZE = 100;

function uploadErrorReason(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'FILE_TOO_LARGE') {
      return `超过 ${formatBytes(MAX_UPLOAD_BYTES)} 上限`;
    }
    if (error.code === 'OCR_UNAVAILABLE') {
      return '图片识别服务暂不可用，请稍后重试';
    }
    if (error.code === 'OCR_TIMEOUT') {
      return '图片识别超时，请稍后重试';
    }
    if (error.code === 'IMAGE_TYPE_MISMATCH') {
      return '图片内容与文件扩展名不匹配';
    }
    if (error.code === 'IMAGE_TOO_LARGE') {
      return '图片尺寸超过识别上限';
    }
    if (error.code === 'IMAGE_INVALID') {
      return '图片文件损坏或格式不受支持';
    }
    if (error.code === 'OCR_PROVIDER_ERROR' || error.code === 'OCR_INVALID_RESPONSE') {
      return '图片识别服务返回异常，请稍后重试';
    }
  }
  return errorMessage(error, '上传失败，请检查文件类型与大小');
}

export function useKnowledgeWorkspace() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // react-query 的 observer.fetch 默认 cancelRefetch，同一 tick 内连点两次「加载更多」
  // 会取消第一次请求再发一次；isFetchingNextPage 要等重渲染才更新，所以用 ref 守卫。
  const fetchingMoreRef = useRef(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 280);
  const [selectedFolder, setSelectedFolder] = useState('all');
  const [selectedCourse, setSelectedCourse] = useState('all');
  const [uploadFolder, setUploadFolder] = useState('');
  const [uploadCourse, setUploadCourse] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);

  const foldersQuery = useQuery({ queryKey: ['folders'], queryFn: listFolders });
  const coursesQuery = useQuery({
    queryKey: ['courses', 'all-for-library'],
    queryFn: () => listCourses({ limit: 100 }),
  });
  const assetsQuery = useInfiniteQuery({
    queryKey: ['assets', debouncedSearch, selectedFolder, selectedCourse],
    queryFn: ({ pageParam }) =>
      listAssets({
        q: debouncedSearch || undefined,
        folderId: selectedFolder === 'all' ? undefined : selectedFolder,
        courseId: selectedCourse === 'all' ? undefined : selectedCourse,
        limit: ASSET_PAGE_SIZE,
        offset: typeof pageParam === 'number' ? pageParam : 0,
      }),
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.offset + lastPage.items.length;
      return lastPage.items.length > 0 && nextOffset < lastPage.total
        ? nextOffset
        : undefined;
    },
  });
  const detailQuery = useQuery({
    queryKey: ['asset', previewAssetId],
    queryFn: () => getAsset(previewAssetId as string),
    enabled: previewAssetId !== null,
  });

  const invalidateLibrary = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['assets'] }),
      queryClient.invalidateQueries({ queryKey: ['asset'] }),
      queryClient.invalidateQueries({ queryKey: ['folders'] }),
      queryClient.invalidateQueries({ queryKey: ['courses'] }),
    ]);
  };

  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      const failed: { name: string; error: unknown }[] = [];
      let uploaded = 0;
      for (const file of files) {
        try {
          await uploadAsset(file, uploadCourse || undefined, uploadFolder || undefined);
          uploaded += 1;
        } catch (error) {
          failed.push({ name: file.name, error });
        }
      }
      return { uploaded, failed };
    },
    onSuccess: async ({ uploaded, failed }) => {
      await invalidateLibrary();
      if (failed.length === 0) {
        toast.success(`${uploaded} 份素材已解析并加入书架`);
        return;
      }
      const names = failed.map((item) => item.name).join('、');
      const reason = uploadErrorReason(failed[0].error);
      toast.error(
        uploaded === 0
          ? `${names}：${reason}`
          : `${uploaded} 份已加入书架，${failed.length} 份失败（${names}）：${reason}`,
      );
    },
    onError: async (error) => {
      await invalidateLibrary();
      toast.error(errorMessage(error, '素材上传失败，请检查文件后重试'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (asset: Asset) => deleteAsset(asset.id),
    onSuccess: async () => {
      setDeleteTarget(null);
      if (previewAssetId === deleteTarget?.id) {
        setPreviewAssetId(null);
      }
      await invalidateLibrary();
      toast.success('素材已从书架移除');
    },
    onError: (error) => {
      toast.error(errorMessage(error, '删除失败，请稍后重试'));
    },
  });

  const handleFiles = (incoming: FileList | File[]) => {
    const files = Array.from(incoming);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (files.length === 0) {
      return;
    }
    if (uploadMutation.isLoading) {
      toast('正在上传上一批素材，请稍候再添加');
      return;
    }

    if (files.some((file) => !isSupportedFile(file))) {
      toast.error('仅支持 PDF、DOCX、PPTX、Markdown、TXT 与 PNG/JPG/WebP 图片');
    }

    const candidates = files.filter(isSupportedFile);
    const oversized = candidates.filter(isOversizedFile);
    const uploadable = candidates.filter((file) => !isOversizedFile(file));
    if (oversized.length === 1) {
      const [file] = oversized;
      toast.error(
        `${file.name} 为 ${formatBytes(file.size)}，超过 ${formatBytes(MAX_UPLOAD_BYTES)} 上限`,
      );
    } else if (oversized.length > 1) {
      toast.error(`${oversized.length} 份文件超过 ${formatBytes(MAX_UPLOAD_BYTES)} 上限，未上传`);
    }

    if (uploadable.length > 0) {
      uploadMutation.mutate(uploadable);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (!uploadMutation.isLoading && event.dataTransfer.files.length > 0) {
      handleFiles(event.dataTransfer.files);
    }
  };

  const handleDownload = async (asset: Asset) => {
    try {
      await downloadAsset(asset);
    } catch (error) {
      toast.error(errorMessage(error, '下载失败，请稍后重试'));
    }
  };

  const folders = foldersQuery.data ?? [];
  const courses = coursesQuery.data?.items ?? [];
  const pages = assetsQuery.data?.pages ?? [];
  // offset 翻页在上传/删除交错时可能让同一条素材出现在相邻两页，按 id 去重。
  const seenAssetIds = new Set<string>();
  const assets: Asset[] = [];
  for (const page of pages) {
    for (const asset of page.items) {
      if (!seenAssetIds.has(asset.id)) {
        seenAssetIds.add(asset.id);
        assets.push(asset);
      }
    }
  }
  const total = pages.length > 0 ? pages[0].total : 0;
  const hasMoreAssets = Boolean(assetsQuery.hasNextPage);
  const isLoadingMoreAssets = assetsQuery.isFetchingNextPage;
  const loadMoreAssets = () => {
    if (!assetsQuery.hasNextPage || fetchingMoreRef.current) {
      return;
    }
    fetchingMoreRef.current = true;
    assetsQuery
      .fetchNextPage()
      .catch(() => undefined)
      .finally(() => {
        fetchingMoreRef.current = false;
      });
  };

  return {
    search,
    setSearch,
    debouncedSearch,
    selectedFolder,
    setSelectedFolder,
    selectedCourse,
    setSelectedCourse,
    uploadFolder,
    setUploadFolder,
    uploadCourse,
    setUploadCourse,
    dragActive,
    setDragActive,
    previewAssetId,
    setPreviewAssetId,
    editingAsset,
    setEditingAsset,
    deleteTarget,
    setDeleteTarget,
    fileInputRef,
    folders,
    courses,
    assets,
    total,
    hasMoreAssets,
    isLoadingMoreAssets,
    loadMoreAssets,
    assetsQuery,
    detailQuery,
    uploadMutation,
    deleteMutation,
    handleFiles,
    handleDrop,
    handleDownload,
  };
}

export type KnowledgeWorkspaceState = ReturnType<typeof useKnowledgeWorkspace>;
