import type { PageServerLoad } from './$types';
import { fetchSets } from '$lib/api';
import { t } from '$lib/i18n/messages';

export const load: PageServerLoad = async ({ fetch, locals }) => {
  const sets = await fetchSets(fetch).catch(() => null);
  return {
    contents: sets && Object.fromEntries(Object.values(sets).map((s) => [s.id, s.content])),
    seo: { title: 'Simulator', description: t(locals.lang).site.defaultDescription }
  };
};
