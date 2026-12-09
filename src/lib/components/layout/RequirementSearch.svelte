<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { localizeError } from '#lib/i18n/catalog.js';
  import type { EnumMessages } from '#lib/i18n/types.js';
  import { resolve } from '$app/paths';
  import Modal from './Modal.svelte';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import type { RequirementMatch } from '#lib/db/repositories/projects.js';

  let { close }: { close: () => void } = $props();
  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.search);
  const project = $derived(workspace.current?.project);
  const routes = $derived({
    safety_constraint: ['/projects/[id]/step1', m.safetyConstraint],
    safety: ['/projects/[id]/step4', i18n.m.enums.requirementDomain.safety],
    security: ['/projects/[id]/stride', 'STRIDE'],
    business: ['/projects/[id]/business', i18n.m.enums.requirementDomain.business],
    consolidated_resource: ['/projects/[id]/performance', i18n.m.enums.requirementDomain.consolidated_resource]
  } as const);
  let query = $state('');
  let results = $state.raw<RequirementMatch[]>([]);
  let failure = $state.raw<unknown>();
  const error = $derived(failure === undefined ? '' : failure instanceof Error ? localizeError(failure, i18n.locale) : m.failure);
  let waiting = $state(false);
  $effect(() => {
    const id = project?.id;
    const term = query.trim();
    results = [];
    failure = undefined;
    if (!id || !term) {
      waiting = false;
      return;
    }
    waiting = true;
    let active = true;
    const timer = setTimeout(() => {
      void workspace.connection.run((api) => api.search(id, term)).then((matches) => {
        if (active) results = matches;
      }).catch((error: unknown) => {
        if (active) failure = error ?? null;
      }).finally(() => { if (active) waiting = false; });
    }, 120);
    return () => { active = false; clearTimeout(timer); };
  });
</script>

<Modal title={i18n.m.shell.search} {close} wide>
  <label class="field">{m.field}<input type="search" bind:value={query} maxlength="500" /></label>
  {#if error}<p class="callout error" role="alert">{error}</p>
  {:else if waiting}<p role="status">{m.searching}</p>
  {:else if query.trim() && !results.length}<p class="muted">{m.empty}</p>{/if}
  {#if project && results.length}
    <ul class="records">
      {#each results as row (row.id)}
        {@const [path, label] = routes[row.domain]}
        <li><div class="record-content"><a class="record-code" href={resolve(path, { id: project.id })} onclick={close}>{row.code} · {label}</a>
          <p>{row.requirement_text}</p></div><span class="pill">{i18n.locale === 'en' ? row.priority : i18n.m.enums.priority[row.priority as keyof EnumMessages['priority']]}</span></li>
      {/each}
    </ul>
    {#if results.length === 100}<p class="muted">{m.cap}</p>{/if}
  {/if}
</Modal>
