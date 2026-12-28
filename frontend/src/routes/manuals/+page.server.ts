import { fetchSets } from '$lib/api';
import { encodeParams } from '$lib/generator';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals }) => {
  const sets = await fetchSets(fetch).catch(() => null);
  const xxl = sets && Object.values(sets).find((s) => s.id === 'starter_xxl');
  return {
    seo: { title: locals.lang === 'de' ? 'Testbahnen' : 'Manual tracks' },
    sample: xxl
      ? encodeParams({
          inventory: { sets: { starter_xxl: 1 }, corrections: {} },
          rapier: true,
          overlap: true,
          required: ['Cannon', 'SwitchLeft'],
          size: 'small',
          seed: 44
        })
      : null
  };
};
