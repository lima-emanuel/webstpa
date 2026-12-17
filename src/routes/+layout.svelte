<script lang="ts">
  import { Tooltip } from 'bits-ui';
  import UserGuide from '#lib/components/guide/UserGuide.svelte';
  import { onMount, tick, type Snippet } from 'svelte';
  import { page } from '$app/state';
  import { asset, resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { registerSW } from 'virtual:pwa-register';
  import { pwaInfo } from 'virtual:pwa-info';
  import { provideI18n } from '#lib/i18n/index.svelte.js';
  import { isLocale, locales } from '#lib/i18n/catalog.js';
  import { provideTheme } from '#lib/theme.svelte.js';
  import { provideWorkspace } from '#lib/workspace.svelte.js';
  import { chooseBackup, chooseProjectFile, listenForLaunch, saveBackup } from '#lib/domain/file-io.js';
  import Icon from '#lib/components/layout/Icon.svelte';
  import Modal from '#lib/components/layout/Modal.svelte';
  import RequirementSearch from '#lib/components/layout/RequirementSearch.svelte';
  import '../app.css';

  let { children }: { children: Snippet } = $props();
  const i18n = provideI18n();
  const theme = provideTheme();
  const workspace = provideWorkspace(() => i18n.locale);
  const m = $derived(i18n.m.shell);
  const languageNames = { en: 'English', 'pt-BR': 'Português (BR)' } as const;
  let panel = $state<'help' | 'about' | 'storage' | 'search'>();
  const sidebarKey = 'webstpa-sidebar-collapsed';
  let collapsed = $state(false);
  let guideOpen = $state(false);
  let guideTrigger = $state<HTMLButtonElement | null>(null);

  function toggleSidebar() {
    collapsed = !collapsed;
    try { localStorage.setItem(sidebarKey, String(collapsed)); } catch { /* Session only. */ }
  }
  function closeGuide() {
    guideOpen = false;
    void tick().then(() => guideTrigger?.focus({ preventScroll: true }));
  }

  let restore = $state<File>();
  let busy = $state(false);
  let dragging = $state(false);
  let availableUpdate = $state(false);
  let offlineReady = $state(false);
  let applyUpdate: (() => Promise<void>) | undefined;
  const help = $derived([
    ['step1', m.helpPurpose, 'help/step_one_stpa.png'],
    ['step2', m.helpStructure, 'help/step_two_stpa.png'],
    ['step3', m.helpUnsafeActions, 'help/step_three_stpa.png'],
    ['step4', m.helpLossScenarios, 'help/step_four_stpa.png'],
    ['step4', m.helpCategories, 'help/new_loss_scenarios_division.png'],
    ['stride', m.helpStride, 'help/security_stride.png'],
    ['stride', m.helpDfd, 'help/security_dfd_map.png'],
    ['stride', m.helpSecurity, 'help/security_ontology.png'],
    ['traceability', m.helpSafety, 'help/safety_ontology.png']
  ] as const);
  const currentHelp = $derived(help.filter(([step]) => page.route.id?.endsWith(`/${step}`)));

  onMount(() => {
    try { collapsed = localStorage.getItem(sidebarKey) === 'true'; } catch { /* Use expanded navigation. */ }
    const stopLocale = i18n.start();
    const stopTheme = theme.start();
    const stop = workspace.start();
    const stopLaunch = listenForLaunch((file) => workspace.queueLaunch(file), (error) => workspace.report(error));
    applyUpdate = registerSW({
      immediate: true,
      onNeedRefresh: () => { availableUpdate = true; },
      onOfflineReady: () => { offlineReady = true; }
    });
    void navigator.serviceWorker?.ready.then(() => { offlineReady = true; });
    return () => { stopLaunch(); stop(); stopTheme(); stopLocale(); };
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
    workspace.run(async () => workspace.open(await chooseProjectFile(i18n.locale)));
  }
  async function restoreWorkspace() {
    if (!restore || busy || workspace.writing || workspace.savingFile) return;
    busy = true;
    try {
      if (restore.size > 128 * 1024 * 1024) throw new Error(m.backupTooLarge);
      const bytes = new Uint8Array(await restore.arrayBuffer());
      await workspace.restore(bytes);
      panel = undefined;
      restore = undefined;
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
  <title>{i18n.m.meta.appTitle}</title>
  {#if pwaInfo}<link rel="manifest" href={pwaInfo.webManifest.href} />{/if}
</svelte:head>
<svelte:window onkeydown={keydown} ondragover={dragOver} ondrop={drop}
  ondragleave={(event) => { if (event.relatedTarget === null) dragging = false; }} />

{#snippet tooltip(label: string)}
  <Tooltip.Portal><Tooltip.Content role="tooltip" class="sidebar-tooltip" side="right" sideOffset={10}>{label}</Tooltip.Content></Tooltip.Portal>
{/snippet}

{#snippet action(icon: string, label: string, handle: () => void, disabled = false)}
  <Tooltip.Root>
    <Tooltip.Trigger onclick={handle} {disabled} aria-label={label}>
      <Icon name={icon} /><span>{label}</span>
    </Tooltip.Trigger>
    {@render tooltip(label)}
  </Tooltip.Root>
{/snippet}

<div class="app-shell" class:collapsed class:with-guide={guideOpen}>
  <aside class="sidebar" aria-label={m.workspaceNav}>
    <div class="sidebar-head">
      <a href={resolve('/')} class="brand" aria-label="WebSTPA">
        <span class="brand-icon"><Icon name="brand" size={24} /></span>
        <span>WebSTPA<small>{i18n.m.meta.brandSubtitle}</small></span>
      </a>
      <button class="icon-button sidebar-toggle" aria-expanded={!collapsed} aria-controls="sidebar-items"
        aria-label={collapsed ? m.expandSidebar : m.collapseSidebar} title={collapsed ? m.expandSidebar : m.collapseSidebar}
        onclick={toggleSidebar}><Icon name="panel" /></button>
    </div>
    <div id="sidebar-items">
      <Tooltip.Provider disabled={!collapsed} delayDuration={200} ignoreNonKeyboardFocus>
        <div class="side-group">
          <span class="side-label">{m.workspace}</span>
          <Tooltip.Root>
            <Tooltip.Trigger>
              {#snippet child({ props })}
                <a {...props} href={resolve('/')} class:active={page.route.id === '/'} aria-label={m.projects}
                  aria-current={page.route.id === '/' ? 'page' : undefined}><Icon name="workspace" /><span>{m.projects}</span></a>
              {/snippet}
            </Tooltip.Trigger>
            {@render tooltip(m.projects)}
          </Tooltip.Root>
          {@render action('folder', m.openProject, open, workspace.status !== 'ready' || workspace.restoring)}
          {@render action('disk', m.backup, () => { panel = 'storage'; restore = undefined; }, workspace.status !== 'ready')}
        </div>
        <div class="side-group">
          <span class="side-label">{m.resources}</span>
          <Tooltip.Root>
            <Tooltip.Trigger bind:ref={guideTrigger} aria-label={m.guide} aria-expanded={guideOpen}
              class={guideOpen ? 'active' : ''} onclick={() => guideOpen = !guideOpen}>
              <Icon name="book" /><span>{m.guide}</span>
            </Tooltip.Trigger>
            {@render tooltip(m.guide)}
          </Tooltip.Root>
          {@render action('file', m.methodology, () => panel = 'help')}
          {@render action('help', m.about, () => panel = 'about')}
        </div>
      </Tooltip.Provider>
    </div>
    <div class="side-footer"><Icon name="shield" size={17} /><span>{m.privacy}</span></div>
  </aside>
  <div class="app-content">
    <header class="topbar">
      <div class="breadcrumbs"><a href={resolve('/')}>{m.workspace}</a>{#if workspace.current}<span>/</span><strong>{workspace.current.project.name}</strong>{/if}</div>
      <div class="topbar-right">
        <div class="status-set" aria-live="polite">
          {#if workspace.current && workspace.status === 'ready'}
            <button class="icon-button" type="button" aria-label={m.search} title={m.search} onclick={() => panel = 'search'}>
              <Icon name="search" size={18} />
            </button>
            <span class="pill" class:attention={workspace.dirty} title={workspace.link ? m.fileStatus : m.unlinkedFileStatus}>{workspace.dirty ? m.notSaved : m.fileUpToDate}</span>
            <button class="secondary compact" disabled={workspace.savingFile || workspace.writing || workspace.restoring} onclick={() => workspace.run(() => workspace.save())}>
              <Icon name="download" size={15} /> {i18n.m.common.save}
            </button>
            <button class="text-button" disabled={workspace.savingFile || workspace.writing || workspace.restoring} onclick={() => workspace.run(() => workspace.save(true))}>{m.saveAs}</button>
          {:else}
            <span class="pill"><span class="status-dot" class:online={workspace.status === 'ready'}></span>{workspace.status === 'ready' ? offlineReady ? m.offlineReady : m.localWorkspace : m.localStorage}</span>
          {/if}
        </div>
        <div class="topbar-controls">
          <button type="button" class="icon-button theme-toggle" aria-label={m.theme} title={m.theme}
            aria-pressed={theme.current === 'dark'} onclick={() => theme.toggle()}>
            <Icon name={theme.current === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
          <label class="locale-select">
            <Icon name="globe" size={16} />
            <select aria-label={m.language} value={i18n.locale} onchange={(event) => {
              const locale = event.currentTarget.value;
              if (isLocale(locale)) i18n.setLocale(locale);
            }}>
              {#each locales as locale (locale)}<option value={locale} lang={locale}>{languageNames[locale]}</option>{/each}
            </select>
          </label>
        </div>
      </div>
    </header>
    <main id="main" class="main-content">
      {#if workspace.error && !workspace.duplicate && panel !== 'storage'}
        <div class="callout error toast" role="alert"><span>{workspace.error}</span>
          <button class="icon-button" aria-label={m.dismissError} onclick={() => workspace.dismissError()}><Icon name="close" size={16} /></button></div>
      {/if}
      {#if workspace.notice}
        <div class="callout toast" role="status"><span>{workspace.notice}</span>
          <button class="icon-button" aria-label={m.dismissNotice} onclick={() => workspace.dismissNotice()}><Icon name="close" size={16} /></button></div>
      {/if}
      {#if availableUpdate}
        <div class="callout toast"><span>{m.update}</span>
          <button class="secondary" disabled={workspace.writing || workspace.savingFile || workspace.restoring} onclick={() => workspace.run(async () => applyUpdate?.())}>{m.reload}</button>
        </div>
      {/if}
      {#if workspace.status === 'ready'}
        {@render children()}
      {:else if workspace.status === 'starting'}
        <div class="state-panel"><p role="status">{m.opening}</p></div>
      {:else if workspace.status === 'unavailable'}
        <div class="state-panel"><h1>{m.unavailable}</h1><p>{workspace.storageMessage}</p>
          <p>{m.editingDisabled}</p>
          <button class="secondary" onclick={() => workspace.run(() => workspace.connection.connect())}>{m.retry}</button></div>
      {:else}
        <div class="state-panel">
          <h1>{workspace.status === 'moved' ? m.moved : m.activeElsewhere}</h1>
          <p>{workspace.status === 'moved' ? m.resumeDescription : m.busyDescription}</p>
          <button class="primary" disabled={busy} onclick={() => workspace.run(async () => {
            busy = true;
            try { await workspace.connection.takeOver(); } finally { busy = false; }
          })}>{workspace.status === 'moved' ? m.resume : m.takeOver}</button>
        </div>
      {/if}
    </main>
  </div>
  <UserGuide open={guideOpen} close={closeGuide} />
</div>

{#if dragging}<div class="drop-screen"><Icon name="upload" size={40} /><strong>{m.drop}</strong></div>{/if}
{#if workspace.duplicate}
  {@const { target, snapshot, targetChanged } = workspace.duplicate}
  <Modal title={m.duplicate} close={() => workspace.run(() => resolveDuplicate('cancel'))}>
    {#if workspace.error}<p class="callout error" role="alert">{workspace.error}</p>{/if}
    {#if target}
      <p>{m.duplicateDescription}</p>
      {#if targetChanged}<p class="callout" role="status">{m.duplicateTargetChanged}</p>{/if}
    {:else}
      <p class="callout" role="status">{m.duplicateTargetRemoved}</p>
    {/if}
    <dl class="break">
      <dt>{m.duplicateId}</dt>
      <dd><code>{snapshot.project.id}</code></dd>
      {#if target}
        <dt>{m.duplicateLocal}</dt>
        <dd><strong>{target.name}</strong><br />{m.duplicateRevision}: <time datetime={target.updated_at}>{target.updated_at}</time></dd>
      {/if}
      <dt>{m.duplicateIncoming}</dt>
      <dd><strong>{snapshot.project.name}</strong><br />{m.duplicateRevision}: <time datetime={snapshot.project.updated_at}>{snapshot.project.updated_at}</time></dd>
    </dl>
    <div class="dialog-actions">
      <button class="secondary" disabled={busy} onclick={() => workspace.run(() => resolveDuplicate('cancel'))}>{i18n.m.common.cancel}</button>
      {#if target}<button class="danger subtle" disabled={busy} onclick={() => workspace.run(() => resolveDuplicate('overwrite'))}>{m.overwrite}</button>{/if}
      <button class="primary" disabled={busy} onclick={() => workspace.run(() => resolveDuplicate('copy'))}>{m.importCopy}</button>
    </div>
  </Modal>
{:else if panel === 'search' && workspace.current}
  <RequirementSearch close={() => panel = undefined} />
{:else if panel === 'help'}
  <Modal title={m.methodology} drawer close={() => panel = undefined}>
    {#each (currentHelp.length ? currentHelp : help) as [, title, path] (path)}
      <figure class="reference"><img loading="lazy" src={asset(path)} alt={title} /><figcaption>{title}</figcaption></figure>
    {/each}
    {#if currentHelp.length}<button class="text-button" onclick={() => { panel = undefined; void goto(resolve('/')); }}>{m.allReferences}</button>{/if}
  </Modal>
{:else if panel === 'about'}
  <Modal title={m.about} close={() => panel = undefined}>
    <p>{m.aboutApp}</p>
    <p>{m.credits} <em>STPA Handbook</em>.</p>
    <p><a href="https://github.com/lima-emanuel/webstpa">{m.source}</a></p>
  </Modal>
{:else if panel === 'storage'}
  <Modal title={m.backup} close={() => { if (!busy) panel = undefined; }}>
    {#if workspace.error}<p class="callout error" role="alert">{workspace.error}</p>{/if}
    <p>{m.backupDescription}</p>
    <div class="toolbar wrap">
      <button class="primary" disabled={busy} onclick={() => workspace.run(() => saveBackup(workspace.connection.run((api) => api.backup()), i18n.locale))}>{m.downloadBackup}</button>
      <button class="secondary" disabled={busy} onclick={() => workspace.run(async () => { restore = await chooseBackup(i18n.locale); })}>{m.chooseBackup}</button>
    </div>
    {#if restore}<p class="callout error">{m.replacePrompt} <strong>{restore.name}</strong>?</p>
      <button class="danger" disabled={busy || workspace.writing || workspace.savingFile || workspace.restoring} onclick={() => workspace.run(restoreWorkspace)}>{m.replace}</button>{/if}
  </Modal>
{/if}
