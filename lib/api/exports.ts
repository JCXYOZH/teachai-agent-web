import { apiDownload, apiPath, apiRequest } from '@/lib/api/client';
import { saveBlobAsFile } from '@/lib/utils/download';
import type {
  ClassroomExport,
  ClassroomExportPayload,
  ClassroomExportsView,
  GenerationJob,
} from '@/lib/api/types';

export function createClassroomExport(
  courseId: string,
  payload: ClassroomExportPayload = {},
): Promise<GenerationJob> {
  return apiRequest<GenerationJob>(apiPath('courses', courseId, 'classroom', 'export'), {
    method: 'POST',
    body: payload,
  });
}

export function listClassroomExports(
  courseId: string,
): Promise<ClassroomExportsView> {
  return apiRequest<ClassroomExportsView>(
    apiPath('courses', courseId, 'classroom', 'exports'),
  );
}

export async function downloadClassroomExport(
  item: ClassroomExport,
): Promise<void> {
  const blob = await apiDownload(apiPath('media', item.media_id, 'content'));
  saveBlobAsFile(blob, item.filename);
}