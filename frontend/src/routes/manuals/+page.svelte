<script lang="ts">
  import { page } from '$app/state';
  import CourseView from '$lib/components/CourseView.svelte';
  import { manual, type Manual } from '$lib/scene/manuals';
  import { localPath } from '$lib/i18n/links';
  let { data } = $props();
  const ids: Manual[] = ['A', 'B', 'H'];
  const id = $derived(ids.find((v) => v === page.url.searchParams.get('track')) ?? 'A');
  let launch = $state(0.32);
  let upperToMerge = $state(false);
  let lowerToCannon = $state(false);
  const course = $derived(manual(id, { upperToMerge, lowerToCannon }));
  const de = $derived(page.data.lang === 'de');
</script>

<h1 class="page-title">{de ? 'Testbahnen' : 'Manual tracks'}</h1>
<nav aria-label={de ? 'Bahn' : 'Track'}>
  {#each ids as key (key)}
    <a
      class="pill"
      class:primary={id === key}
      aria-current={id === key ? 'page' : undefined}
      href={'?track=' + key}
    >
      {(de ? 'Bahn ' : 'Track ') + key}
    </a>
  {/each}
</nav>
<p>
  Starter Set XXL · {id === 'A'
    ? de
      ? 'Eine Kugel, drei Schienenlängen.'
      : 'One marble and all three rail lengths.'
    : id === 'B'
      ? de
        ? 'Zwei Kugeln teilen sich eine Kreuzung.'
        : 'Two marbles share a crossing and a finish.'
      : de
        ? 'Drei Kugeln, zwei Ebenen über der Grundplatte und eine Magnetkanone.'
        : 'Three starting marbles, two raised platforms and a magnetic cannon loaded with two steel balls. Green lines show the switch paths.'}
</p>
{#if id === 'H'}
  <div class="switches">
    <label>
      {de ? 'Obere Weiche' : 'Upper switch'}
      <select bind:value={upperToMerge}>
        <option value={false}>{de ? 'Zuerst zum Fallloch' : 'Drop first'}</option>
        <option value={true}>{de ? 'Zuerst zur Zusammenführung' : 'Junction first'}</option>
      </select>
    </label>
    <label>
      {de ? 'Untere Weiche' : 'Lower switch'}
      <select bind:value={lowerToCannon}>
        <option value={false}>{de ? 'Zuerst zum Ziel' : 'Finish first'}</option>
        <option value={true}>{de ? 'Zuerst zur Kanone' : 'Cannon first'}</option>
      </select>
    </label>
  </div>
  <p class="note">
    {de
      ? 'Die Startstellungen sind geschätzt. Die Weichen schalten nach jeder Durchfahrt um.'
      : 'The starting switch positions are inferred. Each switch alternates after a marble enters from its common side.'}
  </p>
{/if}
{#key course}<CourseView data={course} bind:launch manual />{/key}
<p class="note">
  {de
    ? 'Aus Fotos rekonstruiert. Rinnenform, Reibung und Startgeschwindigkeit sind geschätzt.'
    : 'Reconstructed from the photographed diagrams. Groove profiles, friction and launch speed are estimates. Try a different launch speed to see when a marble stalls or leaves the track.'}
</p>

{#if page.data.generatorEnabled && data.sample}
  <a class="link" href={localPath('/generate?p=' + data.sample, page.data.lang)}>
    {de ? 'Weitere XXL-Bahnen für Rapier generieren' : 'Generate more XXL tracks for Rapier'} →
  </a>
{/if}

<style>
  .switches {
    display: flex;
    gap: 0.8rem 1.4rem;
    flex-wrap: wrap;
    margin: 1rem 0;
  }
  .switches label {
    font-weight: 600;
  }
  .switches select {
    margin-left: 0.4rem;
    border: 1px solid var(--color-ink-soft);
    border-radius: 0.3rem;
    padding: 0.4rem;
    font: inherit;
  }
  nav {
    display: flex;
    gap: 0.6rem;
    flex-wrap: wrap;
    margin-block: 1rem;
  }
  .note {
    color: var(--color-ink-soft);
    max-width: 68ch;
    margin-block: 1rem;
    line-height: 1.5;
  }
</style>
