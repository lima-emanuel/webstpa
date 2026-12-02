<script lang="ts">
  import { resolve } from '$app/paths';
  import Modal from './Modal.svelte';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import type { RequirementMatch } from '#lib/db/repositories/projects.js';

  let { close }: { close: () => void } = $props();
  const workspace = useWorkspace();
  const project = $derived(workspace.current?.project);
  const routes = {
    safety_constraint: ['/projects/[id]/step1', 'System constraint'],
    safety: ['/projects/[id]/step4', 'Safety'],
    security: ['/projects/[id]/stride', 'STRIDE'],
    business: ['/projects/[id]/business', 'Business'],
    consolidated_resource: ['/projects/[id]/performance', 'Consolidated']
  } as const;
  let query = $state('');
  let results = $state.raw<RequirementMatch[]>([]);
  let error = $state('');
  let waiting = $state(false);
  $effect(() => {
    const id = project?.id;
    const term = query.trim();
    results = [];
    error = '';
    if (!id || !term) {
      waiting = false;
      return;
    }
    waiting = true;
    let active = true;
    const timer = setTimeout(() => {
      void workspace.connection.run((api) => api.search(id, term)).then((matches) => {
        if (active) results = matches;
      }).catch((failure: unknown) => {
        if (active) error = failure instanceof Error ? failure.message : 'Search failed.';
      }).finally(() => { if (active) waiting = false; });
    }, 120);
    return () => { active = false; clearTimeout(timer); };
  });
</script>

<Modal title="Search requirements" {close} wide>
  <label class="field">Code, requirement, or mechanism<input type="search" bind:value={query} maxlength="500" /></label>
  {#if error}<p class="callout error" role="alert">{error}</p>
  {:else if waiting}<p role="status">Searching…</p>
  {:else if query.trim() && !results.length}<p class="muted">No requirements match your search.</p>{/if}
  {#if project && results.length}
    <ul class="records">
      {#each results as row (row.id)}
        {@const [path, label] = routes[row.domain]}
        <li><div class="record-content"><a class="record-code" href={resolve(path, { id: project.id })} onclick={close}>{row.code} · {label}</a>
          <p>{row.requirement_text}</p></div><span class="pill">{row.priority}</span></li>
      {/each}
    </ul>
    {#if results.length === 100}<p class="muted">Showing the first 100 matches. Narrow your search to find more specific results.</p>{/if}
  {/if}
</Modal>
