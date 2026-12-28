<script lang="ts">
  import { officialParts } from '$lib/custom';
  import { jsonLdScript } from '$lib/jsonld';
  import { SITE_NAME, PUBLISHER } from '$lib/seo';
  import { page } from '$app/state';
  import CourseView from '$lib/components/CourseView.svelte';
  import { t } from '$lib/i18n/messages';
  import { localPath } from '$lib/i18n/links';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { manual, type Manual } from '$lib/scene/manuals';

  import type { SceneResponse } from '$lib/scene/types';
  import BuildMode from '$lib/components/BuildMode.svelte';
  import { loadInventory, totalParts } from '$lib/inventory';
  import { encodeParams, paramsFromInventory, randomSeed, SIZES, type Size } from '$lib/generator';

  const lang = $derived(page.data.lang);
  const de = $derived(lang === 'de');
  const tracks: Manual[] = ['A', 'B', 'H'];
  let track = $state<Manual>('H');
  let recent = $state.raw<{ code: string; scene: SceneResponse } | null>(null);
  let selected = $state(false);
  const course = $derived(selected && recent ? recent.scene : manual(track));
  let size = $state<Size>('small');
  let canGenerate = $state(false);
  let count = $state(0);
  let overlap = $state(false);
  let canStack = $state(false);
  onMount(async () => {
    const stock = totalParts(loadInventory(), data.contents ?? {});
    canGenerate = Object.values(officialParts(stock)).some((n) => n > 0);
    count = Object.values(stock).reduce((a, b) => a + b, 0);
    canStack = stock.LargeClearLayer >= 2 && stock.BaseLayer >= 4;
    let code;
    try {
      code = localStorage.getItem('marblerun.lastCourse');
    } catch {
      return;
    }
    if (!code || !/^[a-z0-9]{6,12}$/i.test(code)) return;
    const scene = await fetch('/api/course/' + code + '/scene')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (scene) {
      recent = { code, scene };
      selected = true;
    }
  });
  function generate() {
    const params = paramsFromInventory(loadInventory(), [], size, randomSeed());
    params.rapier = true;
    if (overlap && canStack) params.overlap = true;
    goto(localPath('/generate?p=' + encodeParams(params), lang));
  }
  let { data } = $props();
  const m = $derived(t(page.data.lang));
  const origin = $derived(page.data.origin as string | undefined);
  const websiteJsonLd = $derived({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    description: m.site.defaultDescription,
    url: `${origin}${localPath('/', page.data.lang)}`,
    inLanguage: page.data.lang
  });
  const orgJsonLd = $derived({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: PUBLISHER.name,
    url: PUBLISHER.url
  });
</script>

<svelte:head>
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- jsonLdScript sanitizes its input -->
  {@html jsonLdScript(websiteJsonLd)}
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- jsonLdScript sanitizes its input -->
  {@html jsonLdScript(orgJsonLd)}
</svelte:head>

<section class="home-hero">
  <div class="workbench">
    <div class="heading">
      <h1>Simulator</h1>
      <select
        aria-label={de ? 'Bahn' : 'Track'}
        value={selected ? 'last' : track}
        onchange={(e) => {
          selected = e.currentTarget.value === 'last';
          if (!selected) track = e.currentTarget.value as Manual;
        }}
      >
        {#if recent}<option value="last">{recent.code}</option>{/if}
        {#each tracks as id (id)}<option value={id}>
            Starter XXL · {de ? 'Bahn' : 'Track'}
            {id}
          </option>{/each}
      </select>
    </div>
    {#key course}
      <CourseView data={course} manual={!selected} />
      <BuildMode
        data={course}
        course={selected && recent ? recent.code : 'manual-' + track}
        title={selected && recent ? recent.code : 'Starter XXL · ' + track}
      />
    {/key}
  </div>
  <aside>
    <section>
      <h2>{m.nav.build}</h2>
      {#if count}
        <p class="stock">{m.common.pieces(count)}</p>
        <a href={localPath('/build', lang)}>{de ? 'Sammlung bearbeiten' : 'Edit collection'} →</a>
      {:else}
        <p>
          {de
            ? 'Füge Sets und Teile hinzu, um passende Bahnen zu finden.'
            : 'Add sets and pieces to see which courses you can build.'}
        </p>
        <a class="pill primary" href={localPath('/build', lang)}>
          {de ? 'Sammlung anlegen' : 'Add sets & pieces'}
        </a>
      {/if}
    </section>
    {#if data.generatorEnabled && canGenerate}
      <section>
        <h2>{de ? 'Bahn erstellen' : 'Generate a run'}</h2>
        <label>
          {m.generate.size}
          <select bind:value={size}>
            {#each SIZES as v (v)}<option value={v}>{m.generate.sizes[v][0]}</option>{/each}
          </select>
        </label>
        {#if canStack}<label>
            <input type="checkbox" bind:checked={overlap} />
            {de ? 'Ebenen überlappen' : 'Overlapping levels'}
          </label>{/if}
        <button class="pill primary" onclick={generate}>
          {de ? 'Mit meinen Teilen erstellen' : 'Generate with my pieces'}
        </button>
        <a href={localPath('/generate', lang)}>{de ? 'Weitere Optionen' : 'Advanced options'} →</a>
      </section>
    {/if}
    <section>
      <h2>{de ? 'Bahn öffnen' : 'Open a course'}</h2>
      <a class="pill" href={localPath('/courses' + (count ? '?mine=buildable' : ''), lang)}>
        {count ? (de ? 'Baubare Bahnen' : 'Courses I can build') : m.nav.courses}
      </a>
      <form action="/lookup" method="get" role="search">
        <input type="hidden" name="lang" value={lang} />
        <label for="code">{m.home.codeLabel}</label>
        <div class="lookup">
          <input
            id="code"
            name="code"
            placeholder="W9M3TKXB26"
            maxlength="12"
            required
            autocomplete="off"
            spellcheck="false"
          /><button class="pill">{m.home.show}</button>
        </div>
      </form>
      <a href={localPath('/manuals?track=' + track, lang)}>
        {de ? 'Testbahnen und Weichen' : 'Manual tracks & switches'} →
      </a>
    </section>
  </aside>
</section>

<style>
  .home-hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 19rem;
    gap: 2rem;
    align-items: start;
  }
  .workbench,
  aside section {
    border-top: 3px solid var(--color-ink);
    min-width: 0;
  }
  .heading,
  .lookup {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .heading {
    padding: 0.75rem 0;
  }
  h1 {
    font-size: clamp(1.7rem, 3vw, 2.7rem);
    letter-spacing: -0.045em;
    line-height: 1;
    margin: 0;
  }
  h2 {
    font-size: 1.25rem;
    margin: 0;
  }
  aside,
  aside section {
    display: grid;
    gap: 1.5rem;
  }
  aside section {
    padding-top: 1rem;
    gap: 0.85rem;
  }
  p {
    margin: 0;
    color: var(--color-ink-soft);
  }
  .stock {
    font-weight: 750;
    font-size: 1.7rem;
    color: var(--color-ink);
  }
  select,
  .lookup input {
    background: white;
    border: 1px solid var(--color-line);
    padding: 0.55rem;
    min-height: 44px;
    max-width: 100%;
  }
  .lookup input {
    min-width: 0;
    flex: 1;
  }
  label {
    font-weight: 600;
    font-size: 0.95rem;
  }
  aside select {
    display: block;
    width: 100%;
    margin-top: 0.3rem;
  }
  .workbench :global(.course-view .stage) {
    height: clamp(340px, 55vh, 720px);
  }
  @media (max-width: 900px) {
    .home-hero {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
    }
  }
  @media (max-width: 550px) {
    .workbench :global(.course-view .stage) {
      height: 44svh;
    }
    .heading select {
      font-size: 0.86rem;
    }
  }
</style>
