<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { useTheme } from '#lib/theme.svelte.js';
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
  const i18n = useI18n();
  const m = $derived(i18n.m.reports);
  const theme = useTheme();
  const snapshot = $derived(workspace.current!);
  const reports = { stpa: stpaReport, stride: strideReport, performance: performanceReport };
  let type = $state<keyof typeof reports>('stpa');
  let graph: HTMLDivElement | undefined = $state();
  let preview: string | undefined = $state();
  let exporting = $state(false);
  let captureLight = $state(false);
  const report = $derived(reports[type](snapshot, i18n.locale));
  $effect(() => {
    if (report) preview = undefined;
  });

  async function attach(file: File, slot: number) {
    const mime_type = file.type;
    if (mime_type !== 'image/png' && mime_type !== 'image/jpeg') throw new Error(m.wrongImage);
    if (file.size > attachmentLimit) throw new Error(m.largeImage);
    const data = encodeBytes(new Uint8Array(await file.arrayBuffer()));
    await workspace.edit(({ project, tables }) => {
      tables.project_attachments = tables.project_attachments.filter((item) => item.slot_order !== slot);
      tables.project_attachments.push({ id: uuidv7(), project_id: project.id, slot_order: slot,
        filename: file.name, mime_type, data, created_at: new Date().toISOString() });
    });
  }
  const waitForPaint = () => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

  async function capture() {
    const element = graph;
    const { tables } = snapshot;
    if (type !== 'stpa' || !element || !tables.components.some(systemComponent)) return;
    const locale = i18n.locale;
    const { captureDiagram } = await import('#lib/reports/diagram-capture.js');
    try {
      const wasDark = theme.current === 'dark';
      captureLight = true;
      if (wasDark) await waitForPaint();
      return await captureDiagram(element, tables, locale);
    } finally {
      captureLight = false;
    }
  }
  async function print() {
    exporting = true;
    try {
      preview = await capture();
      await waitForPaint();
      window.print();
    } finally { exporting = false; }
  }
  async function pdf() {
    exporting = true;
    const selected = report;
    const locale = i18n.locale;
    try {
      const [diagram, { downloadPdf }] = await Promise.all([capture(), import('#lib/reports/download-pdf.js')]);
      await downloadPdf(selected, diagram, locale);
    } finally { exporting = false; }
  }
</script>

<div class="module-intro no-print"><div><h2>{i18n.m.projectNav.reports}</h2><p>{m.intro}</p></div></div>
<section class="panel stack no-print">
  <div class="toolbar wrap">
    <label class="field">{m.type}<select bind:value={type} disabled={exporting}>
      <option value="stpa">{m.stpa}</option><option value="stride">{m.stride}</option>
      <option value="performance">{m.performance}</option>
    </select></label>
    <button class="primary" disabled={exporting} onclick={() => workspace.run(pdf)}>{exporting ? m.preparing : m.download}</button>
    <button class="secondary" disabled={exporting} onclick={() => workspace.run(print)}>{m.print}</button>
  </div>
  {#if type === 'stpa'}
    <details><summary>{m.attachments}</summary>
      <div class="columns three-columns attachment-slots">
        {#each [1, 2, 3] as slot (slot)}
          {@const item = snapshot.tables.project_attachments.find((entry) => entry.slot_order === slot)}
          <div class="stack"><label class="field">{m.slot(i18n.formatNumber(slot))}
            <input type="file" accept="image/png,image/jpeg" onchange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) workspace.run(() => attach(file, slot));
            }} /></label>
            {#if item}<span class="record-meta break">{item.filename}</span>
              <button class="secondary compact" onclick={() => workspace.run(() => workspace.edit(({ tables }) => {
                tables.project_attachments = tables.project_attachments.filter((entry) => entry.id !== item.id);
              }))}>{m.removeAttachment}</button>{/if}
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
      <h3>{m.diagramHeading}</h3>
      <div class:no-print={Boolean(preview)}><ControlGraph data={snapshot.tables} readOnly forceLight={captureLight} bind:element={graph} /></div>
      {#if preview}<img class="print-diagram" src={preview} alt={m.diagram} />{/if}
    </section>
  {/if}
  {#if !report.sections.length}<p class="muted">{m.emptyReport}</p>{/if}
  {#each report.sections as section}
    <section class="report-section">
      <h3>{section.title}</h3>
      {#if !section.records.length}<p class="muted">{m.empty}</p>{/if}
      {#each section.records as entry}
        <article><h4>{entry.title}</h4>{#each entry.lines.filter(Boolean) as text}<p>{text}</p>{/each}</article>
      {/each}
    </section>
  {/each}
  {#each report.attachments ?? [] as item (item.id)}
    <figure class="report-section"><figcaption>{m.attachment(i18n.formatNumber(item.slot_order), item.filename)}</figcaption>
      <img src={imageSource(item)} alt={m.altAttachment(i18n.formatNumber(item.slot_order))} />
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
