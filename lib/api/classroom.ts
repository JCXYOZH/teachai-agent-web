import { apiPath, apiRequest } from '@/lib/api/client';
import type {
  Classroom,
  ClassroomAnswerItem,
  ClassroomGeneratePayload,
  ClassroomResponsesPayload,
  ClassroomSubmitResult,
  GenerationJob,
} from '@/lib/api/types';

export function getClassroom(courseId: string): Promise<Classroom> {
  return apiRequest<Classroom>(apiPath('courses', courseId, 'classroom'));
}

export function generateClassroom(
  courseId: string,
  payload: ClassroomGeneratePayload = {},
): Promise<GenerationJob> {
  return apiRequest<GenerationJob>(apiPath('courses', courseId, 'classroom', 'generate'), {
    method: 'POST',
    body: payload,
  });
}

export function submitClassroomResponses(
  courseId: string,
  sceneId: string,
  responses: ClassroomAnswerItem[],
): Promise<ClassroomSubmitResult> {
  return apiRequest<ClassroomSubmitResult>(
    apiPath('courses', courseId, 'classroom', 'scenes', sceneId, 'responses'),
    { method: 'PUT', body: { responses } },
  );
}

export function getClassroomResponses(
  courseId: string,
): Promise<ClassroomResponsesPayload> {
  return apiRequest<ClassroomResponsesPayload>(
    apiPath('courses', courseId, 'classroom', 'responses'),
  );
}
