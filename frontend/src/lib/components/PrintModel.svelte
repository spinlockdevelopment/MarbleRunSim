<script lang="ts">
  import { page } from '$app/state';
  import { saveBlob } from '$lib/download';
  import { partLabel } from '$lib/inventory';
  import { attachModel, localModels } from '$lib/print-files';
  import { community } from '../community';
  import { DEFAULT_TOWER } from '../custom';
  import { hardware, modelBytes, packBytes } from '$lib/print-pack';
  let { id }: { id: string } = $props();
  const de = $derived(page.data.lang === 'de');
  const local = $derived($localModels.includes(id));
  const model = $derived(community.get(id));
  const kit = $derived(!local && model && model.components.length > 1);
  const available = $derived(local || model);
  let busy = $state(false);
  let error = $state(false);
  async function run(action: () => Promise<void>) {
    busy = true;
    error = false;
    try {
      await action();
    } catch {
      error = true;
    } finally {
      busy = false;
    }
  }
  async function download() {
    if (kit) {
      const zip = await packBytes(null, [{ id, count: 1, replaces: '', source: 'community' }]);
      saveBlob(new Blob([new Uint8Array(zip)], { type: 'application/zip' }), id + '-kit.zip');
      return;
    }
    const data = await modelBytes(id, local);
    saveBlob(new Blob([data], { type: 'model/stl' }), id + '.stl');
  }
</script>

<div class="stl">
  {#if available}
    <button
      class="download"
      type="button"
      disabled={busy}
      onclick={() => run(download)}
      aria-label={(kit ? 'ZIP · ' : 'STL · ') + partLabel(id, page.data.lang)}
    >
      ↓ {kit ? 'ZIP' : 'STL'} · {local ? (de ? 'Eigene Datei' : 'My file') : 'Community'}
    </button>
  {/if}
  {#if model && !local}
    {#if id === 'Spinner'}<small>
        {de
          ? 'Alternative: Magnetstarter für sechs Kugeln'
          : 'Six-ball magnetic alternative · simultaneous release'}
      </small>{/if}
    {#if model.noncommercial}<small>
        {de ? 'Nur nichtkommerzielle Nutzung' : 'Noncommercial use only'}
      </small>{/if}
    <small>
      <a href={model.source} target="_blank" rel="noreferrer">{model.author}</a> ·
      <a href={model.terms} target="_blank" rel="noreferrer">{model.license}</a>
    </small>
    <details>
      <summary>{de ? 'Druckhinweise' : 'Print notes'}</summary>
      <p>
        {model.title} · {model.notes}
        {#if kit}{#each model.components as component (component.file)}<small>
              {component.copies} ×
              <a href={component.source} target="_blank" rel="noreferrer">
                {component.file.split('/').pop()}
              </a>
            </small>{/each}{/if}
        <a href={model.archive} target="_blank" rel="noreferrer">{de ? 'Archiv' : 'Archive'}</a>
      </p>
    </details>
  {:else if id === DEFAULT_TOWER && !local}
    <small>
      <a href="https://www.thingiverse.com/thing:3333438" target="_blank" rel="noreferrer">
        wieman01 · 8 cm
      </a>
      · {de ? 'Druck unbestätigt' : 'Print unverified'}
    </small>
  {/if}
  <details class="attach">
    <summary>
      {local
        ? de
          ? 'Datei ändern'
          : 'Manage STL'
        : available
          ? de
            ? 'Eigene STL'
            : 'Use my STL'
          : de
            ? 'STL hinzufügen'
            : 'Attach STL'}
    </summary>
    <p>{de ? 'Nur in diesem Browser · bis 16 MiB' : 'This browser only · 16 MiB max'}</p>
    <input
      type="file"
      accept=".stl"
      disabled={busy}
      aria-label={(kit ? 'ZIP · ' : 'STL · ') + partLabel(id, page.data.lang)}
      onchange={(e) => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = '';
        if (file && (!local || confirm(de ? 'STL ersetzen?' : 'Replace this STL?')))
          run(() => attachModel(id, file));
      }}
    />
    {#if local}<button
        type="button"
        disabled={busy}
        onclick={() => {
          if (confirm(de ? 'STL entfernen?' : 'Remove local STL?'))
            run(() => attachModel(id, null));
        }}
      >
        {de ? 'Datei entfernen' : 'Remove file'}
      </button>{/if}
  </details>
  {#if hardware(id)}<small>{de ? 'Zusätzliche Bauteile prüfen' : hardware(id)}</small>{/if}
  {#if error}<p role="alert">
      {de
        ? 'STL nicht verfügbar. Datei und Speicher prüfen.'
        : 'Could not use STL. Check the file and browser storage.'}
    </p>{/if}
</div>

<style>
  .stl {
    font-size: 0.88rem;
    overflow-wrap: anywhere;
    min-width: 0;
  }
  button,
  summary {
    cursor: pointer;
    min-height: 36px;
    line-height: 1.4;
    padding: 0.45rem 0;
  }
  .download {
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  small,
  p {
    display: block;
    font-size: 0.82rem;
    color: var(--color-ink-soft);
    margin: 0;
  }
  input {
    max-width: 100%;
    font-size: 0.82rem;
    margin-block: 0.5rem;
  }
  input::file-selector-button {
    padding: 0.4rem;
    border: 1px solid var(--color-line);
    cursor: pointer;
  }
</style>
