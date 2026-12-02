<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { page } from '$app/state';
  import { asset, resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { registerSW } from 'virtual:pwa-register';
  import { pwaInfo } from 'virtual:pwa-info';
  import { provideWorkspace } from '#lib/workspace.svelte.js';
  import { chooseBackup, chooseProjectFile, listenForLaunch, saveBackup } from '#lib/domain/file-io.js';
  import Icon from '#lib/components/layout/Icon.svelte';
  import Modal from '#lib/components/layout/Modal.svelte';
  import RequirementSearch from '#lib/components/layout/RequirementSearch.svelte';
  import '../app.css';

  let { children }: { children: Snippet } = $props();
  const workspace = provideWorkspace();
  let panel = $state<'help' | 'about' | 'storage' | 'search'>();
  let restore = $state<File>();
  let busy = $state(false);
  let dragging = $state(false);
  let availableUpdate = $state(false);
  let offlineReady = $state(false);
  let applyUpdate: (() => Promise<void>) | undefined;
  const help = [
    ['step1', 'Define the purpose of the analysis', 'help/step_one_stpa.png'],
    ['step2', 'Model the control structure', 'help/step_two_stpa.png'],
    ['step3', 'Identify unsafe control actions', 'help/step_three_stpa.png'],
    ['step4', 'Identify loss scenarios', 'help/step_four_stpa.png'],
    ['step4', 'Causal scenario categories', 'help/new_loss_scenarios_division.png'],
    ['stride', 'STRIDE threat categories', 'help/security_stride.png'],
    ['stride', 'Data flow diagram mapping', 'help/security_dfd_map.png'],
    ['stride', 'Security ontology reference', 'help/security_ontology.png'],
    ['traceability', 'Safety ontology reference', 'help/safety_ontology.png']
  ] as const;
  const currentHelp = $derived(help.filter(([step]) => page.route.id?.endsWith(`/${step}`)));

  onMount(() => {
    const stop = workspace.start();
    const stopLaunch = listenForLaunch((file) => workspace.queueLaunch(file), (error) => workspace.report(error));
    applyUpdate = registerSW({
      immediate: true,
      onNeedRefresh: () => { availableUpdate = true; },
      onOfflineReady: () => { offlineReady = true; }
    });
    void navigator.serviceWorker?.ready.then(() => { offlineReady = true; });
    return () => { stopLaunch(); stop(); };
  });

  function keydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && workspace.current) {
      event.preventDefault();
      workspace.run(() => workspace.save(event.shiftKey));
    }
  }
  function dragOver(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    if (workspace.status === 'ready' && !workspace.restoring) dragging = true;
  }
  function drop(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dragging = false;
    const file = event.dataTransfer.files[0];
    if (file && workspace.status === 'ready' && !workspace.restoring) workspace.run(() => workspace.open(file));
  }
  function open() {
    workspace.run(async () => workspace.open(await chooseProjectFile()));
  }
  async function restoreWorkspace() {
    if (!restore || busy || workspace.writing || workspace.savingFile) return;
    busy = true;
    try {
      if (restore.size > 128 * 1024 * 1024) throw new Error('This backup exceeds 128 MiB.');
      const bytes = new Uint8Array(await restore.arrayBuffer());
      await workspace.restore(bytes);
      panel = undefined;
      restore = undefined;
      workspace.notice = 'Workspace restored.';
    } finally {
      busy = false;
    }
  }
  async function resolveDuplicate(mode: 'overwrite' | 'copy' | 'cancel') {
    if (busy) return;
    busy = true;
    try { await workspace.resolveDuplicate(mode); }
    finally { busy = false; }
  }
</script>

<svelte:head>
  <title>WebSTPA | Systems Analysis Workspace</title>
  {#if pwaInfo}<link rel="manifest" href={pwaInfo.webManifest.href} />{/if}
</svelte:head>
<svelte:window onkeydown={keydown} ondragover={dragOver} ondrop={drop}
  ondragleave={(event) => { if (event.relatedTarget === null) dragging = false; }} />

<div class="app-shell">
  <aside class="sidebar" aria-label="Workspace navigation">
    <a href={resolve('/')} class="brand">
      <span class="brand-icon"><Icon name="brand" size={24} /></span>
      <span>WebSTPA<small>Systems analysis</small></span>
    </a>
    <div class="side-group">
      <span class="side-label">Workspace</span>
      <a href={resolve('/')} class:active={page.route.id === '/'} aria-current={page.route.id === '/' ? 'page' : undefined}><Icon name="workspace" />Projects</a>
      <button onclick={open} disabled={workspace.status !== 'ready' || workspace.restoring}><Icon name="folder" />Open project</button>
      <button onclick={() => { panel = 'storage'; restore = undefined; }} disabled={workspace.status !== 'ready'}><Icon name="disk" />Workspace backup</button>
    </div>
    <div class="side-group">
      <span class="side-label">Resources</span>
      <button onclick={() => panel = 'help'}><Icon name="book" />Methodology</button>
      <button onclick={() => panel = 'about'}><Icon name="help" />About WebSTPA</button>
    </div>
    <div class="side-footer"><Icon name="shield" size={17} /><span>Your analyses stay on this device.</span></div>
  </aside>
  <div class="app-content">
    <header class="topbar">
      <div class="breadcrumbs"><a href={resolve('/')}>Workspace</a>{#if workspace.current}<span>/</span><strong>{workspace.current.project.name}</strong>{/if}</div>
      <div class="status-set" aria-live="polite">
        {#if workspace.current && workspace.status === 'ready'}
          <button class="icon-button" type="button" aria-label="Search requirements" title="Search requirements" onclick={() => panel = 'search'}>
            <Icon name="search" size={18} />
          </button>
          <span class="pill" class:attention={workspace.dirty} title="Status of the portable .stpa file">{workspace.dirty ? 'Not saved to file' : 'File up to date'}</span>
          <button class="secondary compact" disabled={workspace.savingFile || workspace.writing || workspace.restoring} onclick={() => workspace.run(() => workspace.save())}>
            <Icon name="download" size={15} /> Save
          </button>
          <button class="text-button" disabled={workspace.savingFile || workspace.writing || workspace.restoring} onclick={() => workspace.run(() => workspace.save(true))}>Save As</button>
        {:else}
          <span class="pill"><span class="status-dot" class:online={workspace.status === 'ready'}></span>{workspace.status === 'ready' ? offlineReady ? 'Offline ready' : 'Local workspace' : 'Local storage'}</span>
        {/if}
      </div>
    </header>
    <main id="main" class="main-content">
      {#if workspace.error && !workspace.duplicate && panel !== 'storage'}
        <div class="callout error toast" role="alert"><span>{workspace.error}</span>
          <button class="icon-button" aria-label="Dismiss error" onclick={() => workspace.error = ''}><Icon name="close" size={16} /></button></div>
      {/if}
      {#if workspace.notice}
        <div class="callout toast" role="status"><span>{workspace.notice}</span>
          <button class="icon-button" aria-label="Dismiss message" onclick={() => workspace.notice = ''}><Icon name="close" size={16} /></button></div>
      {/if}
      {#if availableUpdate}
        <div class="callout toast"><span>Update available.</span>
          <button class="secondary" disabled={workspace.writing || workspace.savingFile || workspace.restoring} onclick={() => workspace.run(async () => applyUpdate?.())}>Reload</button>
        </div>
      {/if}
      {#if workspace.status === 'ready'}
        {@render children()}
      {:else if workspace.status === 'starting'}
        <div class="state-panel"><p role="status">Opening local workspace…</p></div>
      {:else if workspace.status === 'unavailable'}
        <div class="state-panel"><h1>Local storage unavailable</h1><p>{workspace.storageMessage}</p>
          <p>Editing is disabled because changes could not be saved on this device.</p>
          <button class="secondary" onclick={() => workspace.run(() => workspace.connection.connect())}>Try Again</button></div>
      {:else}
        <div class="state-panel">
          <h1>{workspace.status === 'moved' ? 'Session moved to another tab' : 'WebSTPA is active in another tab'}</h1>
          <p>{workspace.status === 'moved' ? 'Resume here to continue working in this tab.' : 'Close the other tab or take over its workspace.'}</p>
          <button class="primary" disabled={busy} onclick={() => workspace.run(async () => {
            busy = true;
            try { await workspace.connection.takeOver(); } finally { busy = false; }
          })}>{workspace.status === 'moved' ? 'Resume Here' : 'Take Over'}</button>
        </div>
      {/if}
    </main>
  </div>
</div>

{#if dragging}<div class="drop-screen"><Icon name="upload" size={40} /><strong>Drop a .stpa file to open it</strong></div>{/if}
{#if workspace.duplicate}
  <Modal title="Project already exists" close={() => workspace.run(() => resolveDuplicate('cancel'))}>
    {#if workspace.error}<p class="callout error" role="alert">{workspace.error}</p>{/if}
    <p>This file matches an existing project ID. Overwriting replaces the local project and all its records. Import a copy to keep both.</p>
    <div class="dialog-actions">
      <button class="secondary" disabled={busy} onclick={() => workspace.run(() => resolveDuplicate('cancel'))}>Cancel</button>
      <button class="danger subtle" disabled={busy} onclick={() => workspace.run(() => resolveDuplicate('overwrite'))}>Overwrite Existing Project</button>
      <button class="primary" disabled={busy} onclick={() => workspace.run(() => resolveDuplicate('copy'))}>Import as a Copy</button>
    </div>
  </Modal>
{:else if panel === 'search' && workspace.current}
  <RequirementSearch close={() => panel = undefined} />
{:else if panel === 'help'}
  <Modal title="Methodology" drawer close={() => panel = undefined}>
    {#each (currentHelp.length ? currentHelp : help) as [step, title, path] (path)}
      <figure class="reference"><img loading="lazy" src={asset(path)} alt={title} /><figcaption>{title}</figcaption></figure>
    {/each}
    {#if currentHelp.length}<button class="text-button" onclick={() => { panel = undefined; void goto(resolve('/')); }}>View all methodology references from Projects</button>{/if}
  </Modal>
{:else if panel === 'about'}
  <Modal title="About WebSTPA" close={() => panel = undefined}>
    <p>WebSTPA 1.0 is an offline, local-first rewrite of AppSTPA. It is licensed under the GNU General Public License v3.0.</p>
    <p>AppSTPA was developed by Andrei Carniel at Instituto Tecnológico de Aeronáutica (ITA), under the supervision of Prof. Celso Massaki Hirata. The STPA methodology follows Nancy G. Leveson and John P. Thomas’s <em>STPA Handbook</em>.</p>
    <p><a href="https://github.com/lima-emanuel/webstpa">Source code and license</a></p>
  </Modal>
{:else if panel === 'storage'}
  <Modal title="Workspace backup" close={() => { if (!busy) panel = undefined; }}>
    {#if workspace.error}<p class="callout error" role="alert">{workspace.error}</p>{/if}
    <p>A SQLite backup includes every local project and its attachments. Restoring a backup replaces this browser’s entire workspace.</p>
    <div class="toolbar wrap">
      <button class="primary" disabled={busy} onclick={() => workspace.run(() => saveBackup(workspace.connection.run((api) => api.backup())))}>Download SQLite Backup</button>
      <button class="secondary" disabled={busy} onclick={() => workspace.run(async () => { restore = await chooseBackup(); })}>Choose Backup</button>
    </div>
    {#if restore}<p class="callout error">Replace the local workspace with <strong>{restore.name}</strong>?</p>
      <button class="danger" disabled={busy || workspace.writing || workspace.savingFile || workspace.restoring} onclick={() => workspace.run(restoreWorkspace)}>Replace Workspace</button>{/if}
  </Modal>
{/if}
