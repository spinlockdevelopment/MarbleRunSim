<script lang="ts">
  import PrintModel from './PrintModel.svelte';
  import { refreshModels } from '$lib/print-files';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { localPath } from '$lib/i18n/links';
  import { customKey, parseCustom } from '$lib/custom';
  import {
    loadInventory,
    saveInventory,
    totalParts,
    partLabel,
    unlockedCourses,
    type CourseIndex,
    type Parts
  } from '$lib/inventory';
  let { have = $bindable(), index = $bindable() }: { have?: Parts; index?: CourseIndex } = $props();
  const lang = $derived(page.data.lang);
  const de = $derived(lang === 'de');
  let dialog: HTMLDialogElement;
  let contents = $state.raw<Record<string, Parts>>();
  let failed = $state(false);
  let error = $state('');
  let parts = $state<string[]>([]);
  let title = $state('');
  let choice = $state('');
  const defaultName = $derived(de ? 'Leichtbau Turm' : 'Low filament tower');
  let name = $state('');
  let height = $state(8);
  let count = $state(1);
  let saved = $state(false);
  let unlocked = $state.raw<CourseIndex['courses']>([]);
  const custom = $derived(parts.length === 0);
  const id = $derived(custom ? customKey(name, choice || String(height ?? '')) : choice);
  const tower = $derived(id && parseCustom(id)?.height);
  const valid = $derived(!!id && Number.isInteger(count) && count > 0 && count <= 999);
  const owned = $derived(id && have ? (have[id] ?? 0) : 0);
  const unlocks = $derived(
    !saved && valid && have && index && id ? unlockedCourses(have, index.courses, id, count) : []
  );
  const targets = $derived(
    [
      ...new Set(
        Object.values(contents ?? {}).flatMap((s) => Object.keys(s).filter((k) => s[k] > 0))
      )
    ].sort((a, b) => partLabel(a, lang).localeCompare(partLabel(b, lang)))
  );
  onMount(() => {
    refreshModels().catch(() => {});
    fetch('/api/set/list')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json() as Promise<Record<string, { content: Parts }>>;
      })
      .then((sets) => {
        contents = Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, v.content]));
        have = totalParts(loadInventory(), contents);
      })
      .catch(() => (failed = true));
    fetch('/api/courses/index')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json() as Promise<CourseIndex>;
      })
      .then((i) => (index = i))
      .catch(() => (failed = true));
  });
  export function open(label: string, ids: string[]) {
    parts = ids;
    title = label;
    choice = ids[0] ?? '';
    name = defaultName;
    height = 8;
    count = 1;
    saved = false;
    error = '';
    if (contents) have = totalParts(loadInventory(), contents);
    dialog.showModal();
  }
  function add() {
    if (!valid || !id || !contents || saved) return;
    const inv = loadInventory();
    const next = (inv.corrections[id] ?? 0) + count;
    if (next > 999) {
      error = de ? 'Maximal 999 zusätzliche Teile.' : 'Maximum 999 extras per piece.';
      return;
    }
    if (next) inv.corrections[id] = next;
    else delete inv.corrections[id];
    if (!saveInventory(inv)) {
      error = de ? 'Speichern fehlgeschlagen.' : 'Could not save your collection.';
      return;
    }
    unlocked = unlocks;
    have = totalParts(inv, contents);
    saved = true;
  }
</script>

<dialog bind:this={dialog} aria-labelledby="add-title">
  <form
    onsubmit={(e) => {
      e.preventDefault();
      add();
    }}
    oninput={() => (error = '')}
  >
    <header>
      <h2 id="add-title">{title}</h2>
      <button
        type="button"
        class="pill"
        aria-label={de ? 'Schließen' : 'Close'}
        onclick={() => dialog.close()}
      >
        ×
      </button>
    </header>
    {#if saved}
      <p role="status">{de ? 'Hinzugefügt' : 'Added'} · {count} × {partLabel(id!, lang)}</p>
      {#if unlocked.length}
        <section>
          <h3>{de ? 'Jetzt baubar' : 'Now buildable'}</h3>
          {#each unlocked as c (c.code)}<a href={localPath('/course/' + c.code, lang)}>
              {c.title || c.code} →
            </a>{/each}
        </section>
      {/if}
      <a class="pill primary" href={localPath('/build', lang)}>
        {de ? 'Meine Sammlung' : 'My Collection'} →
      </a>
      <button class="pill" type="button" onclick={() => dialog.close()}>
        {de ? 'Weiter' : 'Keep browsing'}
      </button>
    {:else}
      {#if custom}
        <label>Name<input required maxlength="35" bind:value={name} /></label>
        <label>
          {de ? 'Ersetzt' : 'Replaces'}
          <select
            bind:value={choice}
            onchange={(e) => {
              if (e.currentTarget.value && name === defaultName) name = '';
            }}
          >
            <option value="">{de ? 'Fester Turm' : 'Fixed-height tower'}</option>
            <option value="Standalone">
              {de ? 'Kein Ersatz · nur sammeln' : 'None · collection only'}
            </option>
            {#each targets as target (target)}<option value={target}>
                1 × {partLabel(target, lang)}
              </option>{/each}
          </select>
        </label>
        {#if !choice}<label>
            {de ? 'Höhe in großen Höhensteinen' : 'Height in full stackers'}<input
              type="number"
              min="2"
              max="999"
              required
              bind:value={height}
            />
          </label>
        {:else if choice === 'Standalone'}
          <p>
            {de
              ? 'Dieses Teil zählt nicht als Ersatz für andere Teile.'
              : 'This design stays in your collection without replacing an official part.'}
          </p>
        {:else}<p>
            {de
              ? 'Nur für baugleiche Teile.'
              : 'Choose only a part this design can replace one for one.'}
          </p>{/if}
        {#if !id}<p role="alert">
            {de
              ? 'Name mit Buchstaben A–Z, Zahlen und Leerzeichen sowie gültige Höhe eingeben.'
              : 'Use a short name with A–Z, numbers and spaces, and a valid height.'}
          </p>{/if}
      {:else if parts.length > 1}
        <label>
          {de ? 'Bauteil' : 'Component'}<select bind:value={choice}>
            {#each parts as part (part)}<option value={part}>{partLabel(part, lang)}</option>{/each}
          </select>
        </label>
      {/if}
      {#if tower}<p>
          {de
            ? 'Ein Turm pro unbeleuchteter Säule. Weitere Höhensteine passen darüber.'
            : 'One tower per unlit column. Loose stackers can go on top.'}
        </p>{/if}
      {#if id && (custom || parts.length > 1)}{#key id}<PrintModel {id} />{/key}{/if}
      {#if id && have}<p>{de ? 'Im Bestand' : 'In collection'} · <strong>{owned}</strong></p>{/if}
      <label>
        {de ? 'Anzahl hinzufügen' : 'Quantity to add'}<input
          name="quantity"
          type="number"
          min="1"
          max="999"
          required
          bind:value={count}
        />
      </label>
      <section aria-live="polite">
        {#if failed}<p>
            {de ? 'Daten nicht verfügbar.' : 'Collection or course data unavailable.'}
          </p>
        {:else if !index || !have}<p>{de ? 'Laden…' : 'Loading…'}</p>
        {:else if valid}
          <h3>{de ? 'Neu baubare Bahnen' : 'Courses this unlocks'} · {unlocks.length}</h3>
          {#each unlocks as c (c.code)}<a href={localPath('/course/' + c.code, lang)}>
              {c.title || c.code} →
            </a>
          {:else}<p>
              {de
                ? 'Keine weiteren gespeicherten Bahnen mit dieser Menge.'
                : 'No additional saved courses with this quantity.'}
            </p>{/each}
        {/if}
      </section>
      {#if error}<p role="alert">{error}</p>{/if}
      <button class="pill primary" disabled={!valid || !contents} type="submit">
        {de ? 'Zur Sammlung hinzufügen' : 'Add to collection'}
      </button>
    {/if}
  </form>
</dialog>

<style>
  dialog {
    margin: auto;
    background: var(--color-paper);
    color: var(--color-ink);
    width: min(29rem, 94vw);
    max-height: 90dvh;
    overflow: auto;
    padding: 0;
    border-top: 4px solid var(--color-accent);
  }
  dialog::backdrop {
    background: #111820aa;
  }
  form,
  section,
  label {
    display: grid;
    gap: 0.55rem;
    min-width: 0;
  }
  form {
    padding: 1.3rem;
    gap: 1rem;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  h2 {
    font-size: 1.45rem;
    overflow-wrap: anywhere;
  }
  p,
  h2 {
    margin: 0;
  }
  label {
    font-weight: 650;
  }
  input,
  select {
    width: 100%;
    min-width: 0;
    padding: 0.6rem;
    border: 1px solid var(--color-line);
    background: white;
    min-height: 44px;
  }
  section {
    border-top: 1px solid var(--color-line);
    padding-top: 1rem;
    max-height: 14rem;
    overflow: auto;
  }
  section a {
    font-weight: 650;
    text-decoration: underline;
  }
  p {
    color: var(--color-ink-soft);
  }
</style>
