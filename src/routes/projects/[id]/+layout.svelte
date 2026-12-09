<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import type { Snippet } from 'svelte';
  import { useWorkspace } from '#lib/workspace.svelte.js';

  let { children }: { children: Snippet } = $props();
  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.projectNav);
  const id = $derived(page.params.id ?? '');
  let loading = $state(true);
  const routes = $derived([
    ['/projects/[id]/step1', m.purpose],
    ['/projects/[id]/step2', m.structure],
    ['/projects/[id]/step3', m.unsafeActions],
    ['/projects/[id]/step4', m.lossScenarios],
    ['/projects/[id]/traceability', m.traceability],
    ['/projects/[id]/stride', m.stride],
    ['/projects/[id]/business', m.business],
    ['/projects/[id]/performance', m.performance],
    ['/projects/[id]/reports', m.reports]
  ] as const);

  $effect(() => {
    if (workspace.status !== 'ready') return;
    const projectId = id;
    let alive = true;
    loading = true;
    void workspace.select(projectId).catch((error) => workspace.report(error)).finally(() => { if (alive) loading = false; });
    return () => { alive = false; };
  });
</script>

{#if workspace.current?.project.id === id}
  <header class="page-intro project-title">
    <div><h1>{workspace.current.project.name}</h1>
      {#if workspace.current.project.description}<p>{workspace.current.project.description}</p>{/if}</div>
    <span class="pill" aria-live="polite">{workspace.writing ? m.saving : m.saved}</span>
  </header>
  <nav class="project-nav" aria-label={m.modules}>
    {#each routes as [route, label] (route)}
      <a href={resolve(route, { id })} aria-current={page.route.id === route ? 'page' : undefined}>{label}</a>
    {/each}
  </nav>
  {#key id}{@render children()}{/key}
{:else if loading}
  <p role="status">{m.loading}</p>
{:else}
  <div class="state-panel"><h1>{m.notFound}</h1><p>{m.openLocal}</p><a href={resolve('/')}>{m.back}</a></div>
{/if}
