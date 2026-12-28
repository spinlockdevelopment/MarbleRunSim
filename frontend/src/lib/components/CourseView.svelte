<script lang="ts">
  import { compatible, type Trace } from '$lib/scene/replay';
  import { localPath } from '$lib/i18n/links';
  import { loadModels } from '$lib/scene/models';
  import { untrack } from 'svelte';
  import type { SceneResponse } from '$lib/scene/types';
  import type { CameraMode, CourseView, HoverInfo, RenderStats } from '$lib/scene/render';
  import { marbleGroups, routeSummary, statusText } from '$lib/scene/route';
  import { MARBLE_COLOURS, css } from '$lib/scene/palette';
  import { pieceLabel } from '$lib/scene/names';
  import { buildMode } from '$lib/build-mode.svelte';
  import CoursePlan from '$lib/components/CoursePlan.svelte';
  import { page } from '$app/state';
  import { t } from '$lib/i18n/messages';
  import type { Lang } from '$lib/i18n/lang';

  let {
    data,
    hero = false,
    launch = $bindable(0.32),
    verified,
    manual = false,
    demo = false
  }: {
    data: SceneResponse;
    hero?: boolean;
    /** Shows one piece at work: rings the first tile and leaves out the marble list. */
    demo?: boolean;
    verified?: Trace[];
    manual?: boolean;
    launch?: number;
  } = $props();

  let physics = $state(false);

  let traces = $state.raw<Trace[]>();
  let failed = $state(false);
  const usePhysics = $derived(manual || !!verified || physics);
  const canRun = $derived(compatible(data));
  const duration = $derived(Math.max(0, ...(traces ?? []).map((t) => t.seconds)));
  $effect(() => {
    traces = undefined;
    failed = false;
    if (!usePhysics || !canRun) return;
    if (verified && launch === 0.32) {
      traces = verified;
      return;
    }
    const worker = new Worker(new URL('../scene/physics.worker.ts', import.meta.url), {
      type: 'module'
    });
    worker.onmessage = ({ data: result }) => {
      if (result) traces = result;
      else failed = true;
      worker.terminate();
    };
    worker.onerror = () => {
      failed = true;
      worker.terminate();
    };
    worker.postMessage({ course: $state.snapshot(data), launch });
    return () => worker.terminate();
  });

  let host: HTMLDivElement;
  let view = $state<CourseView | null>(null);
  let camera = $state<CameraMode>('free');
  let progress = $state(0);
  let speed = $state(1);
  let playing = $state(false);
  let unavailable = $state(false);
  let hover = $state<HoverInfo | null>(null);
  const lang = $derived((page.data.lang as Lang | undefined) ?? 'en');
  const de = $derived(lang === 'de');
  const m = $derived(t(lang));
  const route = $derived(routeSummary(data, lang));
  const status = $derived(statusText(route, lang));
  const hasMarbles = $derived(route.rollable);
  const groups = $derived(marbleGroups(data, lang));
  let highlighted = $state<number | null>(null);
  let zoomHint = $state(false);
  let zoomHintTimer: ReturnType<typeof setTimeout> | undefined;
  // `?debug` in the address labels pieces with their ids and shows routes.
  let debug = $state(false);
  let perfOnly = $state(false);
  let stats = $state<RenderStats | null>(null);

  function routeText(index: number): string {
    const run = data.marbles[index]?.run;
    if (!run) return '';
    return run.steps
      .map((st) => {
        const tile = data.scene.tiles[st.tile];
        const name = tile ? pieceLabel(tile.kind, lang) : '?';
        const sides = `${st.entered ?? '·'}→${st.left ?? '·'}`;
        return `#${st.tile} ${name} (${sides})`;
      })
      .join('  ›  ');
  }

  function toggleRoute(index: number) {
    highlighted = highlighted === index ? null : index;
    view?.highlightRoute(highlighted);
  }

  // Gives the WebGL context back while the build mode covers the page.
  $effect(() => {
    if (buildMode.open || (usePhysics && !traces)) return;
    const result = traces;
    return untrack(() => start(result));
  });

  function start(result?: Trace[]) {
    const flag = new URL(window.location.href).searchParams.get('debug');
    debug = flag !== null && flag !== '0' && flag !== 'false';
    // `?debug=perf` shows the rendering numbers without the piece labels,
    // which add a draw call and a texture per piece.
    perfOnly = flag === 'perf';
    let disposed = false;
    let created: CourseView | null = null;
    // Starts here so the pieces' models arrive about when the renderer does.
    loadModels(data.scene).catch(() => {});
    import('$lib/scene/render').then((render) => {
      if (disposed) return;
      if (!render.webglAvailable()) {
        unavailable = true;
        return;
      }
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      created = render.createCourseView(host, data, {
        traces: result,
        manual,
        autoplay: !reduced,
        transparent: hero,
        // A demo of a rail has no tile to ring.
        mark: demo && data.scene.tiles[0]?.kind === data.code ? 0 : undefined,
        debug: debug && !hero && !perfOnly,
        onStats: debug && !hero ? (s) => (stats = s) : undefined,
        onProgress: hero ? undefined : (fraction) => (progress = fraction),
        onPlayingChange: (p) => (playing = p),
        onHover: (h) => (hover = h),
        onZoomHint: () => {
          zoomHint = true;
          clearTimeout(zoomHintTimer);
          zoomHintTimer = setTimeout(() => (zoomHint = false), 1600);
        }
      });
      created.setSpeed(speed);
      if (camera !== 'free') created.setCamera(camera);
      if (highlighted !== null) created.highlightRoute(highlighted);
      view = created;
    });
    return () => {
      disposed = true;
      created?.dispose();
      view = null;
    };
  }
</script>

{#if !hero && !demo && hasMarbles}
  <div class="physics">
    {#if manual || verified}<strong>Rapier 3D</strong>
    {:else if canRun}<label><input type="checkbox" bind:checked={physics} /> Rapier 3D</label>
    {:else}<span>
        {de
          ? 'Routenvorschau · Physik für diese Bauteile nicht verfügbar'
          : 'Route preview · Physics unavailable for this combination of pieces'}
      </span>{/if}
    {#if usePhysics}
      <label>
        {de ? 'Startgeschwindigkeit' : 'Launch speed'}
        <select bind:value={launch}>
          {#each [0, 0.16, 0.32, 0.48, 0.64, 0.96, 1.28] as v (v)}<option value={v}>
              {v.toFixed(2)} m/s
            </option>{/each}
        </select>
      </label>
      <span aria-live="polite">
        {failed
          ? de
            ? 'Simulation fehlgeschlagen'
            : 'Simulation failed'
          : !traces
            ? de
              ? 'Berechne…'
              : 'Simulating…'
            : ''}
      </span>
    {/if}
    {#if !manual}<a href={localPath('/manuals', lang)}>
        {de ? 'Testbahnen' : 'Manual tracks'} →
      </a>{/if}
  </div>
{/if}
<figure class="course-view" class:featured={hero} class:demo>
  <div
    class="stage"
    bind:this={host}
    role="img"
    aria-label={m.view.aria(data.title || data.code)}
  ></div>
  {#if debug && !hero}
    <p class="debug-badge">Debug</p>
    {#if stats}
      <dl class="perf" aria-label={m.view.perf.title}>
        <dt>{m.view.perf.triangles}</dt>
        <dd>{stats.triangles.toLocaleString()}</dd>
        <dt>{m.view.perf.calls}</dt>
        <dd>{stats.calls}</dd>
        <dt>{m.view.perf.memory}</dt>
        <dd>{stats.geometries} / {stats.textures}</dd>
        <dt>{m.view.perf.canvas}</dt>
        <dd>{stats.width}×{stats.height} @{stats.pixelRatio}</dd>
        <dt>{m.view.perf.build}</dt>
        <dd>{Math.round(stats.buildMs)} ms</dd>
        <dt>{m.view.perf.frame}</dt>
        <dd>
          {#if stats.frameAvg !== null && stats.frameWorst !== null}
            {stats.frameAvg.toFixed(1)} / {stats.frameWorst.toFixed(1)} ms
          {:else}
            –
          {/if}
          {#if stats.idle}<span class="idle">({m.view.perf.idle})</span>{/if}
        </dd>
      </dl>
    {/if}
  {/if}
  {#if view}
    <p class="hint" aria-hidden="true">
      <span class="fine">{m.view.hintFine}</span>
      <span class="coarse">{m.view.hintCoarse}</span>
    </p>
  {/if}
  {#if zoomHint}
    <p class="zoom-hint" role="status">{m.view.zoomHint}</p>
  {/if}
  {#if hover}
    <div class="tip" style:left={`${hover.x}px`} style:top={`${hover.y}px`} role="status">
      {#if debug}
        <strong>#{hover.tile} · {hover.name}</strong>
        <span>
          cell {hover.cell[0]},{hover.cell[1]} · {hover.level} small stackers up · rotation {hover.rotation}
        </span>
      {:else}
        <strong>{pieceLabel(data.scene.tiles[hover.tile].kind, lang)}</strong>
        <span>{hover.level === 0 ? m.view.onGround : m.view.up(hover.level)}</span>
      {/if}
    </div>
  {/if}
  {#if unavailable && hero}
    <div class="fallback">
      <CoursePlan {data} compact />
    </div>
  {:else if unavailable}
    <p class="notice">{m.view.noWebgl}</p>
  {/if}
  <div class="bar">
    {#if !hero && !demo}
      {#if usePhysics}
        {#if traces}
          <p class="route-status" data-physics>
            {(progress * duration).toFixed(2)} / {duration.toFixed(2)} s · {traces.filter(
              (t) => t.result === 'finished'
            ).length}/{traces.length}
            {de ? 'im Ziel' : 'finished'}
          </p>
        {/if}
      {:else if status}
        <p class="route-status">
          <span class="dot" class:ok={status.result === 'all'} class:some={status.result === 'some'}
          ></span>{status.text}
        </p>
      {/if}
    {/if}
    {#if view}
      {#if !hero && hasMarbles}
        <input
          type="range"
          class="timeline"
          aria-label={m.view.position}
          min="0"
          max="1000"
          value={Math.round(progress * 1000)}
          oninput={(e) => view?.seek(e.currentTarget.valueAsNumber / 1000)}
        />
      {/if}
      <div class="controls">
        {#if hasMarbles}
          <div class="player" role="group" aria-label={m.view.marble}>
            <button
              type="button"
              class="play"
              aria-label={playing ? m.view.pauseAria : m.view.rollAria}
              onclick={() => (playing ? view?.pause() : view?.play())}
            >
              <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14">
                {#if playing}
                  <rect x="3" y="2.5" width="3.4" height="11" />
                  <rect x="9.6" y="2.5" width="3.4" height="11" />
                {:else}
                  <path d="M4 2.2v11.6L13.6 8z" />
                {/if}
              </svg>
              {playing ? m.view.pause : m.view.roll}
            </button>
            <button type="button" aria-label={m.view.restartAria} onclick={() => view?.restart()}>
              <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" class="stroke">
                <path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5" />
                <path d="M2.8 2.2v3.2H6" />
              </svg>
              {m.view.restart}
            </button>
          </div>
        {/if}
        {#if !hero}
          {#if hasMarbles}
            <select
              aria-label={m.view.speed}
              bind:value={speed}
              onchange={(e) => view?.setSpeed(Number(e.currentTarget.value))}
            >
              {#each [0.25, 0.5, 1, 1.5, 2] as rate (rate)}
                <option value={rate}>{rate}×</option>
              {/each}
            </select>
          {/if}
          <label>
            {m.view.camera}
            <select
              bind:value={camera}
              onchange={(e) => view?.setCamera(e.currentTarget.value as CameraMode)}
            >
              <option value="free">{m.view.free}</option>
              <option value="orbit">{m.view.orbit}</option>
              <option value="top">{m.view.top}</option>
              <option value="iso">{m.view.iso}</option>
              {#if hasMarbles}<option value="follow">{m.view.follow}</option>{/if}
            </select>
          </label>
          <button
            type="button"
            onclick={() => {
              camera = 'free';
              view?.resetCamera();
            }}
          >
            {m.view.resetView}
          </button>
        {/if}
      </div>
    {/if}
  </div>
</figure>

{#if !hero && !demo && groups.length > 0 && (!usePhysics || traces)}
  <section class="marbles" aria-labelledby="marbles-title">
    <h3 id="marbles-title">{m.view.marbles}</h3>
    {#each groups as group (group.title)}
      {#if groups.length > 1}<h4>{group.title}</h4>{/if}
      <ul>
        {#each group.lines as line (line.index)}
          <li>
            <button
              type="button"
              aria-pressed={highlighted === line.index}
              disabled={!view}
              onclick={() => toggleRoute(line.index)}
            >
              <span
                class="swatch"
                aria-hidden="true"
                style:background={css(MARBLE_COLOURS[line.index % MARBLE_COLOURS.length])}
              ></span>
              <span class="text">
                <strong>{line.label}</strong>
                {#if traces}
                  {@const trace = traces[line.index]}
                  <span
                    class:ok={trace.result === 'finished'}
                    class:lost={trace.result !== 'finished'}
                  >
                    {de
                      ? {
                          finished: 'Ziel',
                          fell: 'Abgestürzt',
                          stalled: 'Angehalten',
                          spent: 'Kanone entladen',
                          timeout: 'Zeitlimit'
                        }[trace.result]
                      : trace.result === 'spent'
                        ? 'Stopped at spent cannon'
                        : trace.result} · {trace.seconds.toFixed(2)} s · {de ? 'Maximum' : 'Peak'}
                    {trace.peak.toFixed(2)} m/s
                  </span>
                {:else}
                  <span class:ok={line.ok} class:lost={!line.ok}>{line.outcome}</span>
                {/if}
              </span>
            </button>
            {#if debug}
              <details class="route-debug">
                <summary>{m.view.routeById}</summary>
                <p>{routeText(line.index)}</p>
              </details>
            {/if}
          </li>
        {/each}
      </ul>
    {/each}
    {#if traces?.some((t) => t.events.length)}
      <h4>{de ? 'Ereignisse' : 'Mechanism replay'}</h4>
      <p>
        {de
          ? 'Wähle ein Ereignis, um die Wiedergabe anzuhalten.'
          : 'Select an event to pause there. After the cannon fires, the trace follows the steel ball it launched.'}
      </p>
      <div class="events">
        {#each traces
          .flatMap((t, index) => t.events.map((event) => ({ ...event, index })))
          .sort((a, b) => a.time - b.time) as event, i (i)}
          <button
            type="button"
            disabled={!view}
            onclick={() => {
              view?.seek(event.time / duration);
              highlighted = event.index;
              view?.highlightRoute(highlighted);
            }}
          >
            <span
              class="swatch"
              aria-hidden="true"
              style:background={css(MARBLE_COLOURS[event.index % MARBLE_COLOURS.length])}
            ></span>
            {event.time.toFixed(2)} s · {de
              ? {
                  merge: 'Zusammenführung',
                  switch: 'Weiche',
                  catch: 'Fänger',
                  drop: 'Fallloch',
                  cannon: 'Kanone',
                  spent: 'Entladen'
                }[event.kind]
              : event.kind}
          </button>
        {/each}
      </div>
    {/if}
    <p class="list-hint">{m.view.listHint}</p>
  </section>
{/if}

<style>
  .events {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.8rem 0;
  }
  .marbles .events button {
    width: auto;
    font-variant-numeric: tabular-nums;
    border: 1px solid var(--color-rule);
    padding: 0.3rem 0.6rem;
    border-radius: 0.3rem;
  }
  .physics {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.6rem 1.4rem;
    padding: 0.8rem 1rem;
    background: var(--color-table);
    color: var(--color-table-ink);
    font-size: 0.95rem;
  }
  .physics a {
    margin-left: auto;
    color: inherit;
    text-decoration: underline;
  }
  .physics select {
    font: inherit;
    padding: 0.4rem;
    border-radius: 0.25rem;
    margin-left: 0.5rem;
    color-scheme: dark;
  }
  .physics input {
    accent-color: #96da67;
  }
  .route-status {
    font-variant-numeric: tabular-nums;
  }
  .perf {
    position: absolute;
    top: 2.6rem;
    right: 0.75rem;
    margin: 0;
    padding: 0.5rem 0.7rem;
    display: grid;
    grid-template-columns: auto auto;
    gap: 0.1rem 0.7rem;
    border-radius: 2px;
    background: rgb(17 20 23 / 0.8);
    color: #eef0ec;
    font:
      0.75rem/1.35 ui-monospace,
      monospace;
    pointer-events: none;
  }
  .perf dt {
    opacity: 0.75;
  }
  .perf dd {
    margin: 0;
    text-align: right;
  }
  .perf .idle {
    display: block;
    opacity: 0.75;
  }
  .debug-badge {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    margin: 0;
    padding: 0.2rem 0.6rem;
    border-radius: 2px;
    background: var(--color-accent);
    color: var(--color-ink);
    font: 700 0.8rem var(--font-display, sans-serif);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .route-debug {
    margin: 0.25rem 0 0.5rem 2.2rem;
    font-size: 0.85rem;
  }
  .route-debug summary {
    cursor: pointer;
    color: var(--color-ink-soft, #4f565c);
  }
  .route-debug p {
    margin: 0.3rem 0 0;
    font-family: ui-monospace, monospace;
    line-height: 1.5;
    word-break: break-word;
  }
  .course-view {
    position: relative;
    margin: 0;
    background: var(--color-table);
    color: var(--color-table-ink);
    border-radius: 2px;
    overflow: hidden;
  }
  .stage {
    height: min(72vh, 720px);
    min-height: 320px;
    touch-action: pan-y;
    cursor: grab;
  }
  .demo .stage {
    height: min(56vh, 460px);
  }
  .stage:active {
    cursor: grabbing;
  }
  .stage :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
  }
  .hint {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
    margin: 0;
    padding: 0.25rem 0.55rem;
    border-radius: 2px;
    background: rgb(17 20 23 / 0.7);
    color: var(--color-table-soft);
    font-size: 0.8rem;
    pointer-events: none;
  }
  .fallback {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 1rem;
  }
  .zoom-hint {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    margin: 0;
    padding: 0.5rem 0.9rem;
    border-radius: 2px;
    background: rgb(17 20 23 / 0.85);
    color: var(--color-table-ink);
    font-size: 0.95rem;
    pointer-events: none;
  }
  .coarse {
    display: none;
  }
  @media (pointer: coarse) {
    .fine {
      display: none;
    }
    .coarse {
      display: inline;
    }
  }
  .tip {
    position: absolute;
    transform: translate(-50%, calc(-100% - 14px));
    pointer-events: none;
    background: var(--color-card);
    color: var(--color-ink);
    border: 1.5px solid var(--color-rule);
    border-radius: 2px;
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.22);
    padding: 0.35rem 0.6rem;
    font-size: 0.85rem;
    line-height: 1.3;
    display: grid;
    white-space: nowrap;
  }
  .tip span {
    color: var(--color-ink-soft);
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding: 0.6rem 0.75rem 0.6rem 1rem;
    border-top: 1px solid rgb(255 255 255 / 0.07);
  }
  .route-status {
    margin: 0;
    color: var(--color-table-soft);
    font-size: 0.92rem;
  }
  .dot {
    display: inline-block;
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    background: var(--color-brass);
    margin-right: 0.45rem;
  }
  .dot.ok {
    background: #7fcf6a;
  }
  .dot.some {
    background: #f0b33c;
  }
  .notice {
    position: absolute;
    inset: auto 1rem 4rem 1rem;
    color: var(--color-table-ink);
  }
  .timeline {
    width: 100%;
    margin: 0;
    cursor: pointer;
    accent-color: #96da67;
  }
  .controls label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--color-table-soft);
  }
  .controls select {
    color-scheme: dark;
  }
  .controls {
    flex-wrap: wrap;
    align-items: center;
    display: flex;
    gap: 0.5rem;
    margin-left: auto;
  }
  .controls select,
  .controls button {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font: 650 0.95rem/1 var(--font-sans);
    padding: 0 0.95rem;
    min-height: 44px;
    border-radius: 2px;
    border: 1.5px solid rgb(255 255 255 / 0.35);
    color: var(--color-table-ink);
    background: rgb(17 20 23 / 0.35);
    cursor: pointer;
  }
  .controls button:hover {
    border-color: var(--color-table-ink);
  }
  .controls svg {
    fill: currentColor;
  }
  .controls svg.stroke {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .controls .play {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-ink);
  }
  .controls button:focus-visible {
    outline: 3px solid var(--color-brass);
    outline-offset: 2px;
  }
  .featured .stage {
    height: min(74vh, 720px);
  }
  .featured .bar {
    border: 0;
    padding: 0;
    position: absolute;
    right: 0.75rem;
    bottom: 0.75rem;
  }
  @media (max-width: 860px) {
    .featured .stage {
      height: 60vh;
    }
  }
  .player {
    display: flex;
    gap: 0.5rem;
  }

  .marbles {
    margin-top: 1.75rem;
    padding-inline: max(clamp(1rem, 4vw, 3rem), calc(50vw - 46rem + clamp(1rem, 4vw, 3rem)));
  }
  .marbles h3 {
    margin: 0;
    padding-top: 0.7rem;
    border-top: 2px solid var(--color-rule);
    font-size: 1.25rem;
    color: var(--color-ink);
  }
  .marbles ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
  }
  .marbles button {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    width: 100%;
    min-height: 44px;
    padding: 0.5rem 0.25rem;
    text-align: left;
    background: transparent;
    color: var(--color-ink);
    border: 0;
    border-bottom: 1px solid var(--color-line);
    border-radius: 0;
    cursor: pointer;
    font: inherit;
  }
  .marbles button:hover:not(:disabled) {
    background: var(--color-card);
  }
  .marbles button[aria-pressed='true'] {
    background: var(--color-brass-soft);
  }
  .marbles button:disabled {
    cursor: default;
  }
  .marbles button:focus-visible {
    outline: 3px solid var(--color-accent-strong);
    outline-offset: 2px;
  }
  .swatch {
    flex-shrink: 0;
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    box-shadow: inset 0 -2px 3px rgb(0 0 0 / 0.25);
  }
  .marbles .text {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.4rem;
  }
  .marbles .text span {
    color: var(--color-ink-soft);
  }
  .marbles .text span.ok {
    color: var(--color-ink);
    font-weight: 650;
  }
  .marbles .text span.lost {
    color: var(--color-ink-soft);
  }
  .marbles .list-hint {
    margin: 0.4rem 0 0;
    font-size: 0.85rem;
    color: var(--color-ink-soft);
  }
  .marbles h4 {
    margin: 0.9rem 0 0.1rem;
    font: 700 1rem var(--font-sans);
    color: var(--color-ink);
  }
</style>
