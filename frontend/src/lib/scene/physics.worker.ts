import { simulate } from './physics';
import type { SceneResponse } from './types';
self.onmessage = async ({ data }: MessageEvent<{ course: SceneResponse; launch: number }>) => {
  try {
    self.postMessage(await simulate(data.course, data.launch));
  } catch (error) {
    console.error(error);
    self.postMessage(null);
  }
};
