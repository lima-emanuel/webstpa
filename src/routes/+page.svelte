<script lang="ts">
  import { asset } from '$app/paths';
  import { onMount } from 'svelte';
  import { chooseProjectFile } from '#lib/domain/file-io.js';
  import { parseProject, type Project } from '#lib/domain/stpa-schema.js';
  import { projectPath, useWorkspace } from '#lib/workspace.svelte.js';
  import Icon from '#lib/components/layout/Icon.svelte';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { value, type Editor } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  onMount(() => workspace.clearSelection());
  let editor = $state.raw<Editor>();
  let query = $state('');
  let loadingExample = $state('');
  const examples = [
    { name: 'Insulin Pump with Smartphone', tag: 'Medical device', icon: 'heart', file: 'examples/insulin-pump-smartphone.stpa' },
    { name: 'Small Satellite System', tag: 'Space systems', icon: 'satellite', file: 'examples/small-satellite-system.stpa' },
    { name: 'Drone Landing System', tag: 'Autonomous systems', icon: 'drone', file: 'examples/drone-landing-system.stpa' },
    { name: 'Medical Ventilator', tag: 'Medical device', icon: 'activity', file: 'examples/medical-ventilator.stpa' }
  ] as const;
  const projects = $derived(workspace.list.filter((row) => `${row.name} ${row.description}`.toLowerCase().includes(query.trim().toLowerCase())));
  const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  function editProject(project?: Project) {
    editor = {
      title: project ? 'Project details' : 'New project',
      fields: [
        { name: 'name', label: 'Project name', required: true, placeholder: 'e.g., Automated train control' },
        { name: 'description', label: 'Description', kind: 'textarea' }
      ],
      initial: project ? { name: project.name, description: project.description } : undefined,
      submit: project ? 'Save Changes' : 'Create Project',
      save: async (fields) => {
        const name = value(fields, 'name');
        if (!name) throw new Error('Project name is required.');
        const details = { name, description: value(fields, 'description') };
        if (project) await workspace.edit((snapshot) => { Object.assign(snapshot.project, details); }, project.id);
        else await workspace.create(details);
      },
      remove: project ? () => workspace.remove(project.id) : undefined
    };
  }

  async function loadExample(example: typeof examples[number]) {
    if (loadingExample) return;
    loadingExample = example.name;
    try {
      const response = await fetch(asset(example.file));
      if (!response.ok) throw new Error('The example could not be loaded.');
      await workspace.import(parseProject(await response.json()));
    } finally { loadingExample = ''; }
  }
</script>

<section class="page-intro dashboard-intro">
  <h1>Projects</h1>
  <p>Manage safety, security, and resource analyses on this device.</p>
</section>

<section class="workspace-banner" aria-labelledby="quick-start">
  <div class="banner-copy">
    <div class="banner-icon"><Icon name="nodes" size={22} /></div>
    <h2 id="quick-start">Start a systems analysis</h2>
    <p>Create a project from scratch or open an existing <strong>.stpa</strong> file.</p>
    <div class="toolbar wrap">
      <button class="primary" onclick={() => editProject()}><Icon name="plus" size={18} />New Project</button>
      <button class="secondary" onclick={() => workspace.run(async () => workspace.open(await chooseProjectFile()))}><Icon name="upload" size={18} />Open File</button>
    </div>
  </div>
  <svg class="banner-diagram" viewBox="0 0 416 248" fill="none" aria-hidden="true">
    <defs><pattern id="engineering-grid" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#8bbeb5" opacity=".48"/></pattern></defs>
    <rect width="416" height="248" fill="url(#engineering-grid)"/>
    <g stroke="#78a99f" stroke-width="1.5"><path d="M224 71v31m0 48v24m-127-49h72m110 0h59m-241 1v58h49m132 15h55v-52" stroke-dasharray="5 5"/><path d="M98 99V72h69m112 0h56v26"/></g>
    <g fill="#effbf7" stroke="#8dbbb0"><rect x="172" y="41" width="104" height="44" rx="7"/><rect x="52" y="104" width="92" height="43" rx="7"/><rect x="300" y="104" width="92" height="43" rx="7"/><rect x="155" y="176" width="138" height="43" rx="7"/></g>
    <rect x="171" y="101" width="106" height="49" rx="8" fill="#1d7569"/><g fill="#b9e4d9"><rect x="207" y="119" width="34" height="4" rx="2"/><rect x="197" y="129" width="54" height="4" rx="2"/></g>
    <g stroke="#82b4a9" stroke-width="3" stroke-linecap="round"><path d="M202 59h42m-34 10h26M79 120h38m-30 10h22m219-10h38m-30 10h22m-158 63h44m-33 10h22"/></g>
    <g fill="#59a394"><circle cx="98" cy="72" r="4"/><circle cx="335" cy="72" r="4"/><circle cx="97" cy="184" r="4"/><circle cx="333" cy="199" r="4"/></g>
  </svg>
</section>

<section class="dashboard-section" aria-labelledby="local-projects">
  <div class="section-heading">
    <div><h2 id="local-projects">Local Projects <span class="count">{workspace.list.length}</span></h2></div>
    {#if workspace.list.length}
      <label class="search"><Icon name="search" size={17} /><input type="search" placeholder="Search projects" aria-label="Search projects" bind:value={query} /></label>
    {/if}
  </div>
  {#if !workspace.list.length}
    <div class="empty-projects"><div class="empty-icon"><Icon name="folder" size={25} /></div>
      <div><strong>No local projects yet</strong><p>Open a .stpa file, create a project, or load an example below.</p></div>
    </div>
  {:else if !projects.length}
    <p class="empty-projects">No projects match your search.</p>
  {:else}
    <ul class="project-list">
      {#each projects as project (project.id)}
        <li><span class="tile-icon"><Icon name="folder" /></span><div>
          <a href={projectPath(project.id)}>{project.name}</a>
          {#if project.description}<p>{project.description}</p>{/if}
        </div><time datetime={project.updated_at}>{formatDate.format(new Date(project.updated_at))}</time>
          <button class="secondary compact" aria-label={`Edit ${project.name}`} onclick={() => editProject(project)}>Details</button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<section class="dashboard-section" aria-labelledby="example-projects">
  <div class="section-heading"><div><h2 id="example-projects">Example Projects</h2>
    <p>Explore how a completed analysis is structured.</p></div></div>
  <div class="example-grid">
    {#each examples as example (example.file)}
      <button class="example-card" disabled={Boolean(loadingExample)} onclick={() => workspace.run(() => loadExample(example))}>
        <span class="tile-icon"><Icon name={example.icon} size={21} /></span>
        <span class="example-tag">{example.tag}</span>
        <strong>{example.name}</strong>
        <span class="example-action">{loadingExample === example.name ? 'Loading…' : 'Load example'} <Icon name="folder" size={15} /></span>
      </button>
    {/each}
  </div>
</section>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
