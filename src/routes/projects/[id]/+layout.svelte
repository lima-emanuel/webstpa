<script lang="ts">
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import type { Snippet } from 'svelte';
  import { useWorkspace } from '#lib/workspace.svelte.js';

  let { children }: { children: Snippet } = $props();
  const workspace = useWorkspace();
  const id = $derived(page.params.id ?? '');
  let loading = $state(true);
  const routes = [
    ['/projects/[id]/step1', '1. Purpose'],
    ['/projects/[id]/step2', '2. Control Structure'],
    ['/projects/[id]/step3', '3. Unsafe Actions'],
    ['/projects/[id]/step4', '4. Loss Scenarios'],
    ['/projects/[id]/traceability', 'Traceability'],
    ['/projects/[id]/stride', 'STRIDE'],
    ['/projects/[id]/business', 'Business'],
    ['/projects/[id]/performance', 'Resources & Conflicts'],
    ['/projects/[id]/reports', 'Reports']
  ] as const;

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
    <span class="pill" aria-live="polite">{workspace.writing ? 'Saving on device…' : 'Saved on device'}</span>
  </header>
  <nav class="project-nav" aria-label="Analysis modules">
    {#each routes as [route, label] (route)}
      <a href={resolve(route, { id })} aria-current={page.route.id === route ? 'page' : undefined}>{label}</a>
    {/each}
  </nav>
  {#key id}{@render children()}{/key}
{:else if loading}
  <p role="status">Loading project…</p>
{:else}
  <div class="state-panel"><h1>Project not found</h1><p>Open a project from your local workspace.</p><a href={resolve('/')}>Back to projects</a></div>
{/if}
