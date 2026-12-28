<script lang="ts">
  import { officialParts } from '$lib/custom';
  import { goto, replaceState } from '$app/navigation';
  import { saveBlob } from '$lib/download';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import CourseView from '$lib/components/CourseView.svelte';
  import BuildMode from '$lib/components/BuildMode.svelte';
  import { generatedKey } from '$lib/build-progress';
  import BuildSteps from '$lib/components/BuildSteps.svelte';
  import { loadInventory, partLabel, totalParts, type Inventory } from '$lib/inventory';
  import { pieceLabel } from '$lib/scene/names';
  import {
    SIZES,
    encodeParams,
    ownedCount,
    paramsFromInventory,
    randomSeed,
    requestCourses,
    type GenerateFailure,
    type GenerateResult,
    type Size
  } from '$lib/generator';
  import type { SceneResponse } from '$lib/scene/types';
  import { t } from '$lib/i18n/messages';
  import { localPath } from '$lib/i18n/links';
  import type { Lang } from '$lib/i18n/lang';

  let { data } = $props();
  const lang = $derived((page.data.lang as Lang | undefined) ?? 'en');
  const m = $derived(t(lang));

  let inv = $state<Inventory | null>(null);
  let size = $state<Size>('medium');
  let required = $state<string[]>([]);
  let onlyMine = $state(true);
  let chosen = $state(0);
  let copied = $state(false);
  let busy = $state(false);
  let result = $state<GenerateResult | null>(null);
  let failure = $state<GenerateFailure | null>(null);

  const current = $derived(result?.courses[chosen] ?? null);
  const view = $derived<SceneResponse | null>(
    current
      ? {
          code: current.code,
          title: m.generate.suggestion(chosen + 1),
          scene: current.scene,
          marbles: current.marbles
        }
      : null
  );
  const parts = $derived(
    current
      ? Object.entries(current.parts)
          .filter(([, n]) => n > 0)
          .map(([part, n]) => ({ part, label: partLabel(part, lang), n }))
          .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
      : []
  );
  let verify = $state(true);
  let overlap = $state(false);
  let checked = $state(0);

  const de = $derived(lang === 'de');
  import { physicsKinds } from '$lib/scene/replay';
  import { generateVerified } from '$lib/generate-verified';
  const have = $derived(inv ? officialParts(totalParts(inv, data.setContents)) : {});
  const hasInventory = $derived(Object.values(have).some((n) => n > 0));
  const canStack = $derived(have.LargeClearLayer >= 2 && have.BaseLayer >= 4);
  // Owned pieces first, each group alphabetical. Without counted boxes
  // nothing is owned, so the list shows everything.
  const placeable = $derived(
    data.placeable
      .filter((p) => !verify || physicsKinds.includes(p.kind))
      .map((p) => ({
        kind: p.kind,
        label: pieceLabel(p.kind, lang),
        owned: ownedCount(have, p.parts)
      }))
      .sort((a, b) => Number(b.owned > 0) - Number(a.owned > 0) || a.label.localeCompare(b.label))
  );
  const ownedKinds = $derived(placeable.filter((p) => p.owned > 0).length);
  const filterOwned = $derived(onlyMine && hasInventory);
  const requiredMissing = $derived(
    hasInventory ? placeable.filter((p) => p.owned === 0 && required.includes(p.kind)) : []
  );
  const shown = $derived(
    filterOwned ? placeable.filter((p) => p.owned > 0 || required.includes(p.kind)) : placeable
  );

  onMount(() => {
    inv = loadInventory();
    if (data.params) {
      verify = !!data.params.rapier;
      overlap = !!data.params.overlap;
      size = data.params.size ?? 'medium';
      required = [...data.params.required];
    } else if (canStack && have.Cannon && have.SwitchInsert && have.TwoWay) {
      overlap = true;
      required = ['Cannon', 'SwitchLeft'];
      size = 'small';
    }
  });

  // Generating runs here in the browser whenever the address holds new
  // parameters, never during the server render.
  $effect(() => {
    const params = data.params;
    const ac = new AbortController();
    result = null;
    failure = null;
    checked = 0;
    busy = !!params;
    if (!params) return;
    const task = params.rapier
      ? generateVerified(params, data.setContents, ac.signal, (n) => (checked = n))
      : requestCourses(params);
    task
      .then((outcome) => {
        if (ac.signal.aborted) return;
        busy = false;
        if ('failure' in outcome) {
          failure = outcome.failure;
          return;
        }
        result = outcome.result;
        const n = Math.trunc(Number(page.url.searchParams.get('s'))) - 1;
        chosen = Math.max(
          0,
          result.courses.findIndex((c, i) => (c.originalIndex ?? i) === n)
        );
        replaceState(suggestionUrl(), page.state);
      })
      .catch(() => {
        if (ac.signal.aborted) return;
        busy = false;
        failure = { error: 'physics_failed', status: 500, message: '' };
      });
    return () => ac.abort();
  });

  function failureText(f: GenerateFailure): string {
    const piece = f.piece ? pieceLabel(f.piece, lang) : '';
    const g = m.generate;
    switch (f.error) {
      case 'physics_rejected':
        return de
          ? 'Keine Bahn hat den Physiktest bestanden. Versuche eine neue Bahn.'
          : 'No layout passed the Rapier check. Try another seed or fewer required pieces.';
      case 'physics_failed':
        return de
          ? 'Physiktest fehlgeschlagen.'
          : 'Rapier could not complete verification. No unverified tracks were shown.';
      case 'cannot_place':
        return g.cannotPlace(piece);
      case 'not_in_stock':
        return g.notInStock(piece);
      case 'no_course':
        return g.noCourse;
      case 'busy':
      case 'rate_limited':
        return g.busy;
      case 'unreachable':
        return g.unreachable;
      default:
        return lang === 'en' && f.message ? f.message : g.failed;
    }
  }

  async function generate(event: SubmitEvent) {
    event.preventDefault();
    if (!inv) return;
    const params = paramsFromInventory(inv, required, size, randomSeed());
    if (verify) params.rapier = true;
    if (overlap && canStack) params.overlap = true;
    const p = encodeParams(params);
    await goto(localPath(`/generate?p=${p}`, page.data.lang), { noScroll: true });
  }

  function toggle(kind: string) {
    required = required.includes(kind) ? required.filter((k) => k !== kind) : [...required, kind];
  }

  /**
   * Address of the suggestion on show. It names the generator version, so a
   * later version can say that it shows other courses. A link from an older
   * version stays as it is. The first suggestion needs no number.
   */
  function suggestionUrl(): URL {
    const url = new URL(window.location.href);
    if (result && !result.requested_version) url.searchParams.set('p', result.params);
    const slot = result?.courses[chosen]?.originalIndex ?? chosen;
    if (slot > 0) url.searchParams.set('s', String(slot + 1));
    else url.searchParams.delete('s');
    return url;
  }

  function choose(i: number) {
    chosen = i;
    replaceState(suggestionUrl(), page.state);
  }

  async function copyLink() {
    await navigator.clipboard.writeText(suggestionUrl().href);
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }

  function download() {
    if (!current?.app_file) return;
    const bytes = Uint8Array.from(atob(current.app_file), (c) => c.charCodeAt(0));
    saveBlob(new Blob([bytes], { type: 'application/octet-stream' }), `${current.code}.course`);
  }
</script>

<header class="head">
  <h1 class="page-title">{m.generate.title}</h1>
</header>

<details class="options" open={!data.params || !!failure}>
  <summary>{de ? 'Einstellungen' : 'Generator settings'}</summary>
  <p class="page-lead">{m.generate.lead}</p>
  <form class="sheet form" method="get" onsubmit={generate}>
    <noscript>
      <p class="notice">
        {m.generate.noscript} <a href={localPath('/build', page.data.lang)}>{m.nav.build}</a>
      </p>
    </noscript>
    {#if inv && Object.keys(inv.corrections).some((id) => id.startsWith('Custom_'))}
      <p class="notice">
        {de
          ? 'Eigene Teile werden bei gespeicherten Bahnen berücksichtigt. Der Generator verwendet nur Originalteile.'
          : 'Custom pieces count toward saved courses. The generator uses official parts only.'}
      </p>
    {/if}
    {#if inv && !hasInventory && !Object.keys(inv.corrections).length}
      <p class="notice">
        {m.generate.noBoxes} <a href={localPath('/build', page.data.lang)}>{m.generate.addBoxes}</a>
        {m.generate.thenBack}
      </p>
    {/if}

    <fieldset>
      <legend>{m.generate.size}</legend>
      <div class="sizes">
        {#each SIZES.map((v) => [v, ...m.generate.sizes[v]]) as [value, label, hint] (value)}
          <label class="size" class:on={size === value}>
            <input type="radio" name="size" {value} bind:group={size} />
            <strong>{label}</strong>
            <small>{hint}</small>
          </label>
        {/each}
      </div>
    </fieldset>

    {#if hasInventory}
      <div class="validation">
        <label class="physics-only">
          <input
            type="checkbox"
            bind:checked={verify}
            onchange={(e) => {
              if (e.currentTarget.checked)
                required = required.filter((k) => physicsKinds.includes(k));
            }}
          />
          {de ? 'Nur mit Rapier geprüfte Bahnen' : 'Only show tracks that pass Rapier'}
        </label>
        <label class="physics-only">
          <input type="checkbox" disabled={!canStack} bind:checked={overlap} />
          {de ? 'Überlappende Ebenen' : 'Require overlapping levels'}
        </label>
        {#if !canStack}<small>
            {de
              ? 'Benötigt vier Grundplatten und zwei große Ebenen.'
              : 'Requires four baseplates and two large clear levels.'}
          </small>{/if}
      </div>
    {/if}
    {#if placeable.length}
      <fieldset>
        <legend>{m.generate.mustInclude} <small>{m.generate.optional}</small></legend>
        {#if hasInventory}
          <label class="only-mine">
            <input type="checkbox" bind:checked={onlyMine} />
            {m.generate.onlyMine(ownedKinds, placeable.length)}
          </label>
        {/if}
        <div class="chips">
          {#each shown as p (p.kind)}
            {@const missing = hasInventory && p.owned === 0}
            <button
              type="button"
              class="chip"
              class:missing
              aria-pressed={required.includes(p.kind)}
              disabled={missing && !required.includes(p.kind)}
              title={missing ? m.generate.notOwned : undefined}
              onclick={() => toggle(p.kind)}
            >
              {p.label}
              {#if hasInventory}
                <span class="count">{missing ? m.generate.notOwnedShort : `×${p.owned}`}</span>
              {/if}
            </button>
          {/each}
        </div>
        {#if requiredMissing.length}
          <p class="missing-note">
            {m.generate.requiredMissing(requiredMissing.map((p) => p.label).join(', '))}
          </p>
        {/if}
      </fieldset>
    {/if}

    <div class="actions">
      <button class="pill primary" type="submit" disabled={!hasInventory || busy}>
        {busy ? m.generate.generating : result ? m.generate.again : m.generate.go}
      </button>
      {#if hasInventory}
        <small>
          <a href={localPath('/build', lang)}>
            {m.nav.build} · {m.common.pieces(Object.values(have).reduce((a, b) => a + b, 0))}
          </a>
        </small>
      {/if}
    </div>
  </form>
</details>

<svelte:head>
  {#if data.params}<meta name="robots" content="noindex" />{/if}
</svelte:head>

{#if data.error}
  <p class="sheet error" role="alert">{data.error}</p>
{/if}
{#if failure}
  <p class="sheet error" role="alert">{failureText(failure)}</p>
{/if}
{#if busy && data.params}
  <p class="sheet notice" role="status">
    {checked
      ? de
        ? `Rapier prüft Bahnen (${checked})…`
        : `Checking tracks in Rapier (${checked})…`
      : data.params.size === 'xl' || data.params.size === 'xxl'
        ? m.generate.workingBig
        : m.generate.working}
  </p>
{/if}
{#if result?.truncated}
  <p class="sheet notice">{m.generate.truncated}</p>
{/if}
{#if result?.requested_version}
  <p class="sheet notice">{m.generate.olderVersion}</p>
{/if}

{#if result}
  <section class="results" aria-live="polite">
    {#if result.courses.length === 0}
      <p class="sheet notice">{m.generate.noCourse}</p>
    {:else}
      {#if current?.verified}
        <p class="verified" data-verified>
          {de ? 'Rapier geprüft' : 'Rapier verified'} · {result.courses.length}/{checked}
          {de ? 'Bahnen bestanden' : 'layouts passed'} · {de ? 'Start' : 'Launch'} 0.32 m/s
        </p>
      {:else}
        <p>
          {de ? 'Routenvorschau ohne Rapier-Prüfung' : 'Route preview · No Rapier verification'}
        </p>
      {/if}
      <div class="tab-row" role="tablist" aria-label={m.generate.suggestions}>
        {#each result.courses as c, i (c.code)}
          <button
            role="tab"
            class="pill"
            class:primary={i === chosen}
            aria-selected={i === chosen}
            onclick={() => choose(i)}
          >
            {m.generate.suggestion(i + 1)}
          </button>
        {/each}
      </div>

      {#if current && view}
        <div class="course-head">
          <div>
            <p class="generated">
              {m.generate.generated} · {m.generate.suggestion(chosen + 1)}
            </p>
            <p class="meta">{m.generate.labelNote}</p>
          </div>
          <div class="course-actions">
            {#key current.code}
              <BuildMode
                data={view}
                course={generatedKey(result.params, (current.originalIndex ?? chosen) + 1)}
                title={m.generate.suggestion(chosen + 1)}
                primary
              />
            {/key}
            <button type="button" class="pill" onclick={copyLink}>
              {copied ? m.generate.copied : m.generate.copy}
            </button>
            {#if current.app_file}
              <button type="button" class="pill" onclick={download}>{m.generate.download}</button>
            {/if}
          </div>
        </div>

        {#key current.code}
          <div class="bleed"><CourseView data={view} verified={current.verified} /></div>

          <section class="block">
            <h2>{m.generate.buildTitle}</h2>
            <BuildSteps data={view} />
          </section>
        {/key}

        <section class="block">
          <h2>{m.generate.parts}</h2>
          <ul class="parts sheet">
            {#each parts as p (p.part)}
              <li><span class="n">{p.n}</span> {p.label}</li>
            {/each}
          </ul>
        </section>
      {/if}
    {/if}
  </section>
{/if}

<style>
  .options {
    margin-top: 0.75rem;
  }
  .options summary {
    cursor: pointer;
    font-weight: 650;
    padding: 0.65rem 0;
  }

  .validation {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 1.5rem;
  }
  .verified {
    font-weight: 650;
    border-left: 4px solid #538e3f;
    padding: 0.65rem 0.9rem;
    background: #e9f4e5;
    color: #23431c;
    margin: 1rem 0;
  }
  .form {
    margin-top: 2.5rem;
    display: grid;
    gap: 1.75rem;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
  }
  legend {
    font: 750 1.2rem var(--font-display);
    font-stretch: 112%;
    margin-bottom: 0.6rem;
  }
  legend small {
    font: 400 0.9rem var(--font-sans);
    color: var(--color-ink-soft);
  }
  .sizes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .size {
    display: grid;
    min-width: 10rem;
    padding: 0.7rem 0.95rem;
    border: 1.5px solid var(--color-line);
    border-radius: 2px;
    background: var(--color-card);
    cursor: pointer;
  }
  .size:hover {
    border-color: var(--color-rule);
  }
  .size.on {
    border-color: var(--color-rule);
    background: var(--color-brass-soft);
  }
  .size input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
  .size:focus-within {
    outline: 3px solid var(--color-accent);
    outline-offset: 2px;
  }
  .size small {
    color: var(--color-ink-soft);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .chip {
    min-height: 44px;
    padding: 0 0.9rem;
    border-radius: 2px;
    border: 1.5px solid var(--color-line);
    background: var(--color-card);
    color: var(--color-ink);
    cursor: pointer;
  }
  .chip:hover {
    border-color: var(--color-rule);
  }
  .chip[aria-pressed='true'] {
    background: var(--color-ink);
    border-color: var(--color-ink);
    color: var(--color-paper);
  }
  .chip .count {
    margin-left: 0.35rem;
    font-size: 0.85em;
    font-variant-numeric: tabular-nums;
    color: var(--color-ink-soft);
  }
  .chip[aria-pressed='true'] .count {
    color: inherit;
  }
  .chip.missing {
    border-style: dashed;
    color: var(--color-ink-soft);
  }
  .chip.missing:disabled {
    cursor: not-allowed;
  }
  .chip.missing[aria-pressed='true'] {
    background: var(--color-card);
    border-color: #b3261e;
    color: #8a1f17;
  }
  .missing-note {
    margin: 0.6rem 0 0;
    color: #8a1f17;
  }
  .physics-only,
  .only-mine {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 44px;
    margin-bottom: 0.4rem;
    cursor: pointer;
  }
  .physics-only input,
  .only-mine input {
    width: 1.1rem;
    height: 1.1rem;
    accent-color: var(--color-ink);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.8rem;
  }
  .actions small {
    color: var(--color-ink-soft);
  }
  .notice,
  .error {
    margin: 0;
  }
  .error {
    margin-top: 1.5rem;
    border-top-color: #b3261e;
    color: #8a1f17;
  }
  .sheet.notice {
    margin-top: 1.5rem;
  }
  .results {
    margin-top: 2.5rem;
  }
  .tab-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .course-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: end;
    gap: 1rem;
    margin: 1.2rem 0 0.8rem;
  }
  .generated {
    margin: 0;
    font: 750 1.3rem var(--font-display);
    font-stretch: 112%;
  }
  .meta {
    margin: 0.2rem 0 0;
    color: var(--color-ink-soft);
  }
  .course-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .block {
    margin-top: clamp(2.5rem, 5vw, 4rem);
  }
  .block h2 {
    font-size: clamp(1.6rem, 3vw, 2.2rem);
    margin: 0 0 1rem;
    padding-top: 0.8rem;
    border-top: 3px solid var(--color-rule);
  }
  .parts {
    list-style: none;
    margin: 0;
    columns: 16rem;
    column-gap: 2rem;
  }
  .parts li {
    break-inside: avoid;
    padding: 0.3rem 0;
    border-bottom: 1px solid var(--color-line);
  }
  .n {
    display: inline-block;
    min-width: 2.6rem;
    font-weight: 750;
  }
</style>
