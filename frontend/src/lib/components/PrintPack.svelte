<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { saveBlob } from '$lib/download';
  import { partLabel, type Parts, type CourseCheck } from '$lib/inventory';
  import { localModels, refreshModels } from '$lib/print-files';
  import { printPlan, packBytes, hardware } from '$lib/print-pack';
  import PrintModel from './PrintModel.svelte';
  let { check, have }: { check: CourseCheck; have: Parts } = $props();
  import { community } from '../community';
  let noncommercial = $state(false);
  let magnetic = $state(false);
  let custom = $state(true);
  let busy = $state(false);
  let failed = $state(false);
  let loaded = $state(false);
  let storageError = $state(false);
  const lang = $derived(page.data.lang);
  const de = $derived(lang === 'de');
  onMount(async () => {
    try {
      await refreshModels();
    } catch {
      storageError = true;
    } finally {
      loaded = true;
    }
  });
  const jobs = $derived(printPlan(check, have, $localModels, custom, noncommercial, magnetic));
  const printable = $derived(jobs.filter((j) => j.source !== 'unavailable'));
  const count = $derived(printable.reduce((s, j) => s + j.count, 0));
  const unavailable = $derived(
    jobs.filter((j) => j.source === 'unavailable').reduce((s, j) => s + j.count, 0)
  );
  async function download() {
    failed = false;
    busy = true;
    try {
      const data = await packBytes(check, jobs);
      saveBlob(
        new Blob([new Uint8Array(data)], { type: 'application/zip' }),
        check.course.code + '-print.zip'
      );
    } catch {
      failed = true;
    } finally {
      busy = false;
    }
  }
</script>

<details class="pack" open={page.url.hash === '#print-pack'}>
  <summary>
    {de ? 'Druckpaket' : 'Print pack'} · {count}
    {de ? 'mit STL' : 'with STL'} · {unavailable}
    {de ? 'ohne Datei' : 'without files'}
  </summary>
  <label>
    <input type="checkbox" bind:checked={custom} disabled={busy} />
    {de ? 'Passende Türme und Ersatzteile verwenden' : 'Use fitted towers and custom replacements'}
  </label>
  {#if jobs.some((j) => j.source !== 'local' && community.get(j.id)?.noncommercial)}
    <label>
      <input type="checkbox" bind:checked={noncommercial} disabled={busy} />
      {de
        ? 'Modelle für nichtkommerzielle Nutzung einschließen'
        : 'Include noncommercial models for personal use'}
    </label>
  {/if}
  {#if custom && noncommercial && jobs.some((j) => j.id === 'Spinner' && j.source !== 'local')}
    <label>
      <input type="checkbox" bind:checked={magnetic} disabled={busy} />
      {de
        ? 'Magnetstarter statt Spinner (sechs Kugeln gleichzeitig)'
        : 'Use a magnetic starter for Spinner (six balls at once, magnets required)'}
    </label>
  {/if}
  <p>
    {de
      ? 'Ein Modell pro Typ. Mengen stehen in der CSV-Datei. Passform und Zusatzteile vor dem Drucken prüfen.'
      : 'One file per design. Set copies using quantities.csv. Check fit and hardware before printing.'}
  </p>
  {#if storageError}<p role="alert">
      {de ? 'Eigene Dateien nicht verfügbar' : 'Local files unavailable. Community files only.'}
    </p>{/if}
  <button class="pill primary" type="button" disabled={busy || !loaded} onclick={download}>
    {busy
      ? '…'
      : printable.length
        ? de
          ? 'Druckpaket laden (.zip)'
          : 'Download print ZIP'
        : de
          ? 'Teileliste laden (.zip)'
          : 'Download checklist ZIP'}
  </button>
  {#if failed}<p role="alert">
      {de
        ? 'ZIP fehlgeschlagen. Dateien und Größe prüfen.'
        : 'ZIP failed. Check attached files and the 128 MiB pack limit.'}
    </p>{/if}
  <ul>
    {#each jobs as job (job.id)}
      <li>
        <div>
          <strong>{job.count} × {partLabel(job.id, lang)}</strong>
          {#if job.replaces}<small>
              {de ? 'Ersetzt' : 'Replaces'}
              {partLabel(job.replaces, lang)}
            </small>{/if}
          {#if job.source === 'unavailable'}<small>
              {community.has(job.id)
                ? de
                  ? 'Nicht im ZIP'
                  : 'Excluded from ZIP'
                : de
                  ? 'Keine Datei'
                  : 'No file · source or attach'}
            </small>{/if}
          {#if hardware(job.id)}<small>
              {de ? 'Zusätzliche Bauteile prüfen' : 'Check hardware'}
            </small>{/if}
        </div>
        <PrintModel id={job.id} />
      </li>
    {/each}
  </ul>
</details>

<style>
  .pack {
    margin-top: 0.9rem;
    max-width: 46rem;
    padding: 0.75rem 1rem;
    background: var(--color-card);
    border: 1px solid var(--color-line);
  }
  summary {
    cursor: pointer;
    font-weight: 700;
    padding: 0.4rem 0;
  }
  label {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    margin: 0.65rem 0;
  }
  p {
    max-width: 60ch;
    margin: 0.5rem 0 1rem;
    color: var(--color-ink-soft);
  }
  ul {
    padding: 0;
    margin: 1rem 0 0;
  }
  li {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0.6rem 0;
    border-top: 1px solid var(--color-line);
    overflow-wrap: anywhere;
  }
  small {
    display: block;
    color: var(--color-ink-soft);
  }
</style>
