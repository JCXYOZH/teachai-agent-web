import { ApiError, ApiNetworkError } from '@/lib/api/client';
import { getGenerationJob } from '@/lib/api/generation';
import type { GenerationJob } from '@/lib/api/types';

export interface WaitForJobOptions {
  signal?: AbortSignal;
  intervalMs?: number;
  timeoutMs?: number;
  /** 连续瞬时错误（网络中断 / 5xx / 429 / 408）的最大容忍次数，超过即抛出。 */
  maxTransientFailures?: number;
  onProgress?: (job: GenerationJob) => void;
}

export class JobPollAbortedError extends Error {
  constructor() {
    super('Generation polling was aborted');
    this.name = 'AbortError';
  }
}

const DEFAULT_INTERVAL_MS = 2000;
const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_MAX_TRANSIENT_FAILURES = 3;

/** 瞬时错误可重试；401/404 等确定性失败立即抛出。 */
function isTransientPollError(error: unknown): boolean {
  if (error instanceof ApiNetworkError) {
    return true;
  }
  return (
    error instanceof ApiError &&
    (error.status >= 500 || error.status === 429 || error.status === 408)
  );
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new JobPollAbortedError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(new JobPollAbortedError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function waitForGenerationJob(
  jobId: string,
  options: WaitForJobOptions = {},
): Promise<GenerationJob> {
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxTransientFailures =
    options.maxTransientFailures ?? DEFAULT_MAX_TRANSIENT_FAILURES;
  const startedAt = Date.now();
  let transientFailures = 0;

  for (;;) {
    if (options.signal?.aborted) {
      throw new JobPollAbortedError();
    }
    let job: GenerationJob;
    try {
      job = await getGenerationJob(jobId);
    } catch (error) {
      if (
        !isTransientPollError(error) ||
        transientFailures >= maxTransientFailures
      ) {
        throw error;
      }
      transientFailures += 1;
      await delay(intervalMs * 2 ** (transientFailures - 1), options.signal);
      continue;
    }
    transientFailures = 0;
    options.onProgress?.(job);
    if (job.status === 'completed') {
      return job;
    }
    if (job.status === 'failed') {
      throw new ApiError(
        502,
        job.error_code ?? 'GENERATION_FAILED',
        job.error_message ?? 'Generation failed',
      );
    }
    if (Date.now() - startedAt > timeoutMs) {
      throw new ApiError(504, 'GENERATION_POLL_TIMEOUT', 'Generation timed out');
    }
    await delay(intervalMs, options.signal);
  }
}
