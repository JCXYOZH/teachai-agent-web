import type { GenerationJob } from '@/lib/api/types';
import { retryGenerationJob } from '@/lib/api/generation';
import {
  JobPollAbortedError,
  waitForGenerationJob,
} from '@/lib/classroom/wait-for-job';

export interface RetryFlowHandlers {
  signal?: AbortSignal;
  onProgress?: (job: GenerationJob) => void;
  onDone: (job: GenerationJob) => Promise<void> | void;
}

export async function retryGenerationJobFlow(
  jobId: string,
  handlers: RetryFlowHandlers,
): Promise<GenerationJob> {
  if (handlers.signal?.aborted) {
    throw new JobPollAbortedError();
  }
  const job = await retryGenerationJob(jobId);
  const finished = await waitForGenerationJob(job.id, {
    signal: handlers.signal,
    onProgress: handlers.onProgress,
  });
  await handlers.onDone(finished);
  return finished;
}
