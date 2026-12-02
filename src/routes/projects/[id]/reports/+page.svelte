<script lang="ts">
  import { uuidv7 } from 'uuidv7';
  import ControlGraph from '#lib/components/diagrams/ControlGraph.svelte';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { attachmentLimit } from '#lib/domain/stpa-schema.js';
  import { encodeBytes } from '#lib/db/repositories/projects.js';
  import { systemComponent } from '#lib/domain/control-structure-checker.js';
  import { stpaReport } from '#lib/reports/stpa-pdf.js';
  import { strideReport } from '#lib/reports/stride-pdf.js';
  import { performanceReport } from '#lib/reports/performance-pdf.js';
  import { imageSource } from '#lib/reports/report-model.js';

  const workspace = useWorkspace();
  const snapshot = $derived(workspace.current!);
  const reports = { stpa: stpaReport, stride: strideReport, performance: performanceReport };
  let type = $state<keyof typeof reports>('stpa');
  let graph: HTMLDivElement | undefined = $state();
  let preview: string | undefined = $state();
  let exporting = $state(false);
  const report = $derived(reports[type](snapshot));
  $effect(() => {
    if (report) preview = undefined;
  });

  async function attach(file: File, slot: number) {
    const mime_type = file.type;
    if (mime_type !== 'image/png' && mime_type !== 'image/jpeg') throw new Error('Choose a PNG or JPEG image.');
    if (file.size > attachmentLimit) throw new Error('Attachments must be 2 MiB or smaller.');
    const data = encodeBytes(new Uint8Array(await file.arrayBuffer()));
    await workspace.edit(({ project, tables }) => {
      tables.project_attachments = tables.project_attachments.filter((item) => item.slot_order !== slot);
      tables.project_attachments.push({ id: uuidv7(), project_id: project.id, slot_order: slot,
        filename: file.name, mime_type, data, created_at: new Date().toISOString() });
    });
  }
  async function capture() {
    if (type !== 'stpa' || !graph || !snapshot.tables.components.some(systemComponent)) return;
    const { captureDiagram } = await import('#lib/reports/diagram-capture.js');
    return captureDiagram(graph, snapshot.tables);
  }
  async function print() {
    exporting = true;
    try {
      preview = await capture();
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      window.print();
    } finally { exporting = false; }
  }
  async function pdf() {
    exporting = true;
    const selected = report;
    try {
      const [diagram, { downloadPdf }] = await Promise.all([capture(), import('#lib/reports/download-pdf.js')]);
      await downloadPdf(selected, diagram);
    } finally { exporting = false; }
  }
</script>

<div class="module-intro no-print"><div><h2>Reports</h2><p>Preview or export analysis reports without sending project data off this device.</p></div></div>
<section class="panel stack no-print">
  <div class="toolbar wrap">
    <label class="field">Report type<select bind:value={type} disabled={exporting}>
      <option value="stpa">STPA Report</option><option value="stride">STRIDE Report</option>
      <option value="performance">Performance &amp; Conflict Report</option>
    </select></label>
    <button class="primary" disabled={exporting} onclick={() => workspace.run(pdf)}>{exporting ? 'Preparing…' : 'Download PDF'}</button>
    <button class="secondary" disabled={exporting} onclick={() => workspace.run(print)}>Print Report</button>
  </div>
  {#if type === 'stpa'}
    <details><summary>Project diagram attachments</summary>
      <div class="columns three-columns attachment-slots">
        {#each [1, 2, 3] as slot (slot)}
          {@const item = snapshot.tables.project_attachments.find((entry) => entry.slot_order === slot)}
          <div class="stack"><label class="field">Diagram slot {slot}
            <input type="file" accept="image/png,image/jpeg" onchange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) workspace.run(() => attach(file, slot));
            }} /></label>
            {#if item}<span class="record-meta break">{item.filename}</span>
              <button class="secondary compact" onclick={() => workspace.run(() => workspace.edit(({ tables }) => {
                tables.project_attachments = tables.project_attachments.filter((entry) => entry.id !== item.id);
              }))}>Remove Attachment</button>{/if}
          </div>
        {/each}
      </div>
    </details>
  {/if}
</section>
<article class="panel print-report">
  <header><h2>{report.name}</h2><h3>{report.project.name}</h3><p>{report.project.description}</p></header>
  {#if type === 'stpa' && snapshot.tables.components.some(systemComponent)}
    <section class="report-section">
      <h3>Control Structure Diagram</h3>
      <div class:no-print={Boolean(preview)}><ControlGraph data={snapshot.tables} readOnly bind:element={graph} /></div>
      {#if preview}<img class="print-diagram" src={preview} alt="Control structure diagram" />{/if}
    </section>
  {/if}
  {#if !report.sections.length}<p class="muted">No records for this report yet.</p>{/if}
  {#each report.sections as section}
    <section class="report-section">
      <h3>{section.title}</h3>
      {#if !section.records.length}<p class="muted">No records.</p>{/if}
      {#each section.records as entry}
        <article><h4>{entry.title}</h4>{#each entry.lines.filter(Boolean) as text}<p>{text}</p>{/each}</article>
      {/each}
    </section>
  {/each}
  {#each report.attachments ?? [] as item (item.id)}
    <figure class="report-section"><figcaption>Attachment {item.slot_order} · {item.filename}</figcaption>
      <img src={imageSource(item)} alt={`Project diagram attachment ${item.slot_order}`} />
    </figure>
  {/each}
</article>

<style>
  .attachment-slots { padding-top: .8rem; }
  .print-report header p { margin-top: .3rem; }
  .report-section { margin-top: 1rem; padding-top: .8rem; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
  .report-section h3 { margin-bottom: .5rem; color: var(--teal-dark); }
  .report-section article { margin-bottom: .7rem; }
  .report-section h4 { font-weight: 700; }
  .report-section p { font-size: .93rem; }
  .report-section img { max-height: 440px; object-fit: contain; }
  .print-diagram { display: none; }
  @media print {
    .print-diagram { display: block; }
    .report-section h3 { break-after: avoid; }
  }
</style>
