export const SITE_NAME = 'MarbleRunSim';
export const DEFAULT_TITLE = 'MarbleRunSim, a GraviTrax course index';
export const DEFAULT_DESCRIPTION =
  'Look up any GraviTrax course by its code to see the full bill of materials, or enter the sets you own to find every track you can build.';
export const PUBLISHER = {
  name: 'Spinlock Development',
  url: 'https://github.com/spinlockdevelopment'
};

export function buildPageTitle(pageTitle: string | undefined): string {
  if (!pageTitle || pageTitle === SITE_NAME) return SITE_NAME;
  return `${pageTitle} · ${SITE_NAME}`;
}
