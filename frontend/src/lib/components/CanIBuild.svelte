<script lang="ts">
  import PrintPack from './PrintPack.svelte';
  import { onMount } from 'svelte';
  import {
    checkCourse,
    loadInventory,
    partLabel,
    totalParts,
    type CourseCheck,
    type IndexedCourse,
    type CourseIndex
  } from '$lib/inventory';

  import { page } from '$app/state';
  import { t } from '$lib/i18n/messages';
  import { localPath } from '$lib/i18n/links';
  import type { Lang } from '$lib/i18n/lang';

  let { code, requirements }: { code: string; requirements: IndexedCourse | null } = $props();
  const lang = $derived((page.data.lang as Lang | undefined) ?? 'en');
  const m = $derived(t(lang));

  type State =
    | { kind: 'loading' }
    | { kind: 'unknown' }
    | { kind: 'checked'; check: CourseCheck; have: Record<string, number> };
  let state = $state<State>({ kind: 'loading' });

  onMount(async () => {
    const inv = loadInventory();
    try {
      const [index, sets] = await Promise.all([
        requirements
          ? null
          : fetch('/api/courses/index').then((r) => r.json() as Promise<CourseIndex>),
        fetch('/api/set/list').then(
          (r) => r.json() as Promise<Record<string, { content: Record<string, number> }>>
        )
      ]);
      const course = requirements ?? index?.courses.find((c) => c.code === code);
      if (!course) {
        state = { kind: 'unknown' };
        return;
      }
      const contents = Object.fromEntries(Object.entries(sets).map(([id, s]) => [id, s.content]));
      const have = totalParts(inv, contents);
      state = { kind: 'checked', have, check: checkCourse(have, course) };
    } catch {
      state = { kind: 'unknown' };
    }
  });
</script>

<div id="print-pack" class="can" aria-live="polite">
  {#if state.kind === 'unknown'}<p>
      {lang === 'de' ? 'Druckliste nicht verfügbar.' : 'Parts list unavailable for printing.'}
    </p>
  {:else if state.kind === 'checked' && !Object.keys(state.have).length}
    <p><a href={localPath('/build', page.data.lang)}>{m.can.countBoxes}</a>{m.can.toSee}</p>
  {:else if state.kind === 'checked' && state.check.missingTotal === 0}
    <p class="yes"><span class="circled">{m.can.yes}</span></p>
  {:else if state.kind === 'checked'}
    <p>
      <span class="dot"></span>{m.can.short(state.check.missingTotal)}
      {state.check.missing
        .slice(0, 6)
        .map(([p, n]) => `${n}× ${partLabel(p, lang)}`)
        .join(', ')}{state.check.missing.length > 6
        ? m.can.more(state.check.missing.length - 6)
        : ''}.
      <a href={localPath('/build', page.data.lang)}>{m.can.help}</a>
    </p>
  {/if}
  {#if state.kind === 'checked'}
    {#if state.check.missingTotal > 0}<PrintPack check={state.check} have={state.have} />{/if}
    {#each Object.entries(state.check.custom) as [part, n] (part)}
      <p>{lang === 'de' ? 'Mit' : 'Using'} {n} × {partLabel(part, lang)}</p>
    {/each}
  {/if}
</div>

<style>
  .can p {
    margin: 0;
    color: var(--color-ink);
  }
  .can a {
    color: var(--color-ink);
  }
  .dot {
    display: inline-block;
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    background: var(--color-brass);
    margin-right: 0.45rem;
  }
  .yes {
    padding: 0.35rem 0 0.35rem 0.6rem;
    font-weight: 650;
  }
</style>
