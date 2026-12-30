<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n/messages';
  import { localPath } from '$lib/i18n/links';
  let { data } = $props();
  const lang = $derived(page.data.lang);
  const m = $derived(t(lang));
  import PrintModel from '$lib/components/PrintModel.svelte';
  import { localModels } from '$lib/print-files';
  import AddPiece from '$lib/components/AddPiece.svelte';
  import { partLabel, piecePriorities, type CourseIndex, type Parts } from '$lib/inventory';
  import { community, communityTowers } from '$lib/community';
  import { DEFAULT_TOWER, parseCustom } from '$lib/custom';
  let have = $state<Parts>();
  let index = $state.raw<CourseIndex>();
  const priorities = $derived(have && index ? piecePriorities(have, index) : []);
  const ranked = $derived(
    priorities.filter(
      (row) =>
        (!communityOnly || community.has(row.id)) &&
        partLabel(row.id, lang).toLowerCase().includes(filter.trim().toLowerCase())
    )
  );
  import { hardware } from '$lib/print-pack';
  const printFirst = $derived(
    ranked
      .filter(
        ({ id, unlocks }) =>
          unlocks > 0 && (community.has(id) || $localModels.includes(id)) && !hardware(id)
      )
      .slice(0, 3)
  );
  let picker: AddPiece;
  const de = $derived(lang === 'de');
  let communityOnly = $state(false);
  const custom = $derived(
    [
      ...new Set([
        DEFAULT_TOWER,
        ...communityTowers,
        ...$localModels.filter((k) => parseCustom(k)),
        ...Object.keys(have ?? {}).filter((k) => parseCustom(k))
      ])
    ].filter(
      (k) =>
        (!communityOnly || community.has(k)) &&
        partLabel(k, lang).toLowerCase().includes(filter.trim().toLowerCase())
    )
  );
  let filter = $state('');
  const shown = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    return data.groups
      .map((g) => ({
        ...g,
        pieces: g.pieces.filter(
          (p) =>
            (!communityOnly || p.parts.some((id) => community.has(id))) &&
            (p.name.toLowerCase().includes(q) || p.words.includes(q))
        )
      }))
      .filter((g) => g.pieces.length > 0);
  });
</script>

<AddPiece bind:this={picker} bind:have bind:index />
{#snippet add(label: string, parts: string[])}
  <button
    class="add"
    type="button"
    aria-label={(de ? 'Hinzufügen: ' : 'Add ') + label}
    onclick={() => picker.open(label, parts)}
  >
    <span>
      {de ? 'Bestand' : 'Owned'}
      {have ? parts.reduce((n, id) => n + (have?.[id] ?? 0), 0) : '–'}
    </span><strong>+ {de ? 'Hinzufügen' : 'Add'}</strong>
  </button>
{/snippet}
<header class="head">
  <h1 class="page-title">{m.pieces.title}</h1>
  <p class="page-lead">
    {de
      ? 'Wähle ein Teil und prüfe vor dem Hinzufügen, welche Bahnen du damit bauen kannst.'
      : 'Choose Add to see which courses a piece unlocks before saving it.'}
  </p>
  <p class="print-note">
    {de
      ? 'Community-Drucke mit Quellen und Lizenzen. Eigene Dateien bleiben in diesem Browser.'
      : 'Community STLs include print notes and licenses. Your own files take priority in this browser.'}
  </p>
  <label class="search">
    <span class="sr-only">{m.pieces.find}</span>
    <input type="search" placeholder={m.pieces.placeholder} bind:value={filter} />
  </label>
  <label class="community-filter">
    <input type="checkbox" bind:checked={communityOnly} />
    {de ? 'Nur Community-STLs' : 'Community STLs only'}
  </label>
</header>

{#if index && have && Object.keys(have).length && ranked.length}
  {#if printFirst.length}
    <section class="print-first">
      <h2>
        {de
          ? 'Drucke diese Teile zuerst, um die meisten Bahnen zu bauen'
          : 'Print these first to unlock the most courses'}
      </h2>
      <ol>
        {#each printFirst as row (row.id)}
          <li data-part={row.id}>
            {row.copies} × {partLabel(row.id, lang)} — {row.unlocks}
            {de
              ? row.unlocks === 1
                ? 'Bahn'
                : 'Bahnen'
              : row.unlocks === 1
                ? 'course'
                : 'courses'}
          </li>
        {/each}
      </ol>
    </section>
  {/if}
  <details class="priorities">
    <summary>
      {de ? 'Was dir am meisten bringt' : 'What unlocks the most courses?'} · {index.courses.length}
      {de ? 'Bahnen' : 'courses'}
    </summary>
    <p>
      {de
        ? 'Menge für jeweils eine Bahn. Freigeschaltet zählt nur Bahnen, denen allein dieses Teil fehlt.'
        : 'Choose a piece to see which courses need only that type. The copy count covers one build at a time. “Missing in” includes courses that also need other parts.'}
    </p>
    <table>
      <thead>
        <tr>
          <th>{de ? 'Teil' : 'Piece'}</th><th>{de ? 'Menge' : 'Copies'}</th><th>
            {de ? 'Freigeschaltet' : 'Unlocks'}
          </th><th>{de ? 'Fehlt in' : 'Missing in'}</th>
        </tr>
      </thead>
      <tbody>
        {#each ranked as row (row.id)}
          <tr data-part={row.id}>
            <td>
              <button
                type="button"
                onclick={() =>
                  picker.open(partLabel(row.id, lang), [row.id], Math.min(999, row.copies || 1))}
              >
                {partLabel(row.id, lang)}
              </button>
              {#if community.has(row.id)}<small>STL</small>{/if}
            </td>
            <td>{row.copies || '–'}</td><td>{row.unlocks}</td><td>{row.missing}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </details>
{/if}
<section class="custom">
  <div class="heading">
    <h2>{de ? 'Eigene Teile' : 'Custom pieces'}</h2>
    <button
      type="button"
      class="pill"
      onclick={() => picker.open(de ? 'Eigenes Teil' : 'Custom piece', [])}
    >
      + {de ? 'Eigenes Teil' : 'New custom piece'}
    </button>
  </div>
  {#each custom as id (id)}
    <div class="custom-row" data-part={id}>
      <strong>{partLabel(id, lang)}</strong>
      <PrintModel {id} />
      {@render add(partLabel(id, lang), [id])}
    </div>
  {/each}
</section>
{#each shown as g (g.group)}
  <section class="group">
    <h2>{m.pieces.groups[g.group]}</h2>
    <ul class="register">
      {#each g.pieces as p (p.slug)}
        <li>
          <a class="piece" href={localPath(`/pieces/${p.slug}`, lang)}>
            {#if p.kind}
              <img
                src={`/pieces/${p.kind}.webp`}
                alt=""
                width="480"
                height="360"
                loading="lazy"
                decoding="async"
              />
            {:else}
              <span class="blank"></span>
            {/if}
            <span class="name">{p.name}</span>
            {#if p.courses}<span class="n">{m.common.courses(p.courses)}</span>{/if}
          </a>
          <div>
            {@render add(p.name, p.parts)}
            {#each p.parts as id (id)}
              {#if p.parts.length > 1}<small>{partLabel(id, lang)}</small>{/if}
              <PrintModel {id} />
            {/each}
          </div>
        </li>
      {/each}
    </ul>
  </section>
{:else}
  {#if !custom.length}<p class="empty">{m.pieces.none(filter)}</p>{/if}
{/each}

<style>
  .print-first ol {
    list-style: decimal;
    padding-left: 1.5rem;
  }
  .print-first,
  .priorities {
    margin-top: 1rem;
    background: white;
    padding: 1rem;
    border: 1px solid var(--color-line);
    max-height: 28rem;
    overflow: auto;
  }
  .priorities summary,
  .priorities button {
    font-weight: 700;
    cursor: pointer;
    text-align: left;
  }
  .priorities button {
    text-decoration: underline;
    text-underline-offset: 3px;
    overflow-wrap: anywhere;
    min-height: 2.5rem;
  }
  .priorities p,
  .priorities small {
    color: var(--color-ink-soft);
    font-size: 0.86rem;
  }
  .priorities table {
    width: 100%;
    border-collapse: collapse;
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-size: 0.9rem;
  }
  .priorities :is(td, th) {
    border-bottom: 1px solid var(--color-line);
    padding: 0.25rem;
  }
  .priorities :is(td, th):first-child {
    text-align: left;
  }
  .priorities th {
    background: white;
    position: sticky;
    top: -1rem;
  }

  .community-filter {
    display: inline-flex;
    gap: 0.5rem;
    margin-top: 0.8rem;
    align-items: center;
  }
  .print-note {
    color: var(--color-ink-soft);
  }
  .register .add {
    width: 100%;
  }
  .custom {
    margin-top: 1.75rem;
    padding: 1rem;
    background: white;
    border-top: 2px solid var(--color-rule);
  }
  .custom-row,
  .heading,
  .add {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    flex-wrap: wrap;
  }
  .custom-row {
    margin-top: 0.75rem;
    border-top: 1px solid var(--color-line);
    padding-top: 0.65rem;
    overflow-wrap: anywhere;
  }
  .register li {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 0.65rem;
    min-width: 0;
  }
  .add {
    border: 1px solid var(--color-line);
    font-size: 0.9rem;
    cursor: pointer;
    min-height: 44px;
    background: white;
    padding: 0.45rem 0.65rem;
  }
  .add:hover {
    border-color: var(--color-accent);
  }
  .add strong {
    color: var(--color-accent-strong);
  }
  .custom-row .add {
    min-width: 10rem;
  }

  .search input {
    width: 100%;
    max-width: 32rem;
    margin-top: 1.5rem;
    min-height: 48px;
    padding: 0 0.25rem;
    border: 0;
    border-bottom: 3px solid var(--color-rule);
    border-radius: 0;
    background: transparent;
    color: var(--color-ink);
    font-size: 1.15rem;
  }
  .search input:focus-visible {
    outline: none;
    border-bottom-color: var(--color-accent);
  }
  .group {
    margin-top: clamp(2rem, 4vw, 3rem);
    padding-top: 0.7rem;
    border-top: 2px solid var(--color-rule);
  }
  h2 {
    margin: 0;
    font-size: 1.6rem;
  }
  .register {
    list-style: none;
    margin: 1rem 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 1.5rem 1rem;
  }
  .piece {
    display: grid;
    gap: 0.1rem;
    color: var(--color-ink);
    text-decoration: none;
  }
  .piece img,
  .blank {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 4 / 3;
    margin-bottom: 0.35rem;
    border-radius: 2px;
    background: var(--color-table);
  }
  .blank {
    background: transparent;
    border: 1px solid var(--color-line);
  }
  .name {
    font-weight: 650;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  .piece:hover .name {
    text-decoration: underline;
    text-decoration-thickness: 2px;
  }
  .n {
    color: var(--color-ink-soft);
    font-size: 0.9rem;
  }
  .empty {
    margin-top: 2rem;
    color: var(--color-ink-soft);
  }
</style>
