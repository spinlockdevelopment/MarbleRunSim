import {
  requestCourses,
  encodeParams,
  type GenerateParams,
  type Suggestion,
  type GenerateResult,
  type GenerateFailure
} from './generator';
import { physicsStock } from './scene/replay';
import { totalParts, type Parts } from './inventory';

function check(courses: Suggestion[], overlap: boolean, signal: AbortSignal) {
  return new Promise<Suggestion[]>((resolve, reject) => {
    const worker = new Worker(new URL('./scene/verify.worker.ts', import.meta.url), {
      type: 'module'
    });
    function finish(result: Suggestion[] | null) {
      signal.removeEventListener('abort', cancel);
      worker.terminate();
      if (result) resolve(result);
      else reject(new Error('Rapier unavailable'));
    }
    const cancel = () => finish(null);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = cancel;
    worker.onmessage = (e) => finish(e.data);
    worker.postMessage({ courses, overlap });
  });
}

export async function generateVerified(
  params: GenerateParams,
  sets: Record<string, Parts>,
  signal: AbortSignal,
  progress: (n: number) => void,
  verify = check,
  request = requestCourses
): Promise<{ result: GenerateResult; checked: number } | { failure: GenerateFailure }> {
  const stock = physicsStock(totalParts({ ...params.inventory, version: 1 }, sets));
  let checked = 0;
  const attempts = params.size === 'xl' || params.size === 'xxl' ? 2 : 3;
  for (let i = 0; i < attempts; i++) {
    if (signal.aborted) throw new Error('cancelled');
    const seed = ((params.seed ?? 0) + i) % 2 ** 53;
    const response = await request({ ...params, inventory: stock, seed });
    if ('failure' in response) {
      if (response.failure.error === 'no_course' && i + 1 < attempts) continue;
      return response;
    }
    if (signal.aborted) throw new Error('cancelled');
    const { result } = response;
    checked += result.courses.length;
    progress(checked);
    const courses = await verify(result.courses, !!params.overlap, signal);
    if (courses.length) {
      // Share the winning seed and keep the original candidate numbers stable.
      return {
        checked,
        result: {
          ...result,
          courses,
          params: encodeParams({ ...params, seed, v: params.v ?? result.version })
        }
      };
    }
  }
  return { failure: { error: 'physics_rejected', message: String(checked), status: 422 } };
}
