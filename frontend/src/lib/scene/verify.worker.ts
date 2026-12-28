import { simulate } from './physics';
import { passes, physicsCourse } from './verification';
import type { Suggestion } from '../generator';

self.onmessage = async ({ data }: MessageEvent<{ courses: Suggestion[]; overlap: boolean }>) => {
  try {
    const courses: Suggestion[] = [];
    for (const [index, candidate] of data.courses.entries()) {
      const course = physicsCourse({ ...candidate, title: candidate.code });
      if (!course) continue;
      const traces = await simulate(course);
      if (passes(course, traces, data.overlap)) {
        courses.push({
          ...candidate,
          scene: course.scene,
          marbles: course.marbles,
          verified: traces,
          originalIndex: index
        });
      }
    }
    self.postMessage(courses);
  } catch (e) {
    console.error(e);
    self.postMessage(null);
  }
};
