<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { untrack } from 'svelte';
  import { createVirtualizer } from '@tanstack/svelte-virtual';
  import { ucaTypes } from '#lib/domain/stpa-schema.js';
  import type { computeMatrix, UcaType, Context } from '#lib/domain/uca-matrix.js';
  let { matrix, select }: {
    matrix: ReturnType<typeof computeMatrix>;
    select: (type: UcaType, context: Context) => void;
  } = $props();
  const i18n = useI18n();
  const m = $derived(i18n.m.matrix);
  let viewport: HTMLDivElement | undefined = $state();
  const virtual = createVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: 0, getScrollElement: () => viewport ?? null, estimateSize: () => 54, overscan: 8, scrollMargin: 42
  });
  $effect(() => {
    const count = matrix.rows.length;
    const element = viewport;
    untrack(() => $virtual.setOptions({ count, getScrollElement: () => element ?? null }));
  });
  const virtualRows = $derived($virtual.getVirtualItems());
  const spacerTop = $derived(Math.max(0, (virtualRows[0]?.start ?? 42) - 42));
  const spacerBottom = $derived(Math.max(0, $virtual.getTotalSize() - (virtualRows.at(-1)?.end ?? 42) + 42));
  function measure(node: HTMLTableRowElement) {
    untrack(() => $virtual.measureElement(node));
    return { destroy: () => untrack(() => $virtual.measureElement(null)) };
  }
</script>
<!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling for a virtualized table) -->
<div class="table-scroll matrix-scroll" bind:this={viewport} tabindex="0" role="region" aria-label={m.title}>
  <table class="data-table matrix">
    <thead><tr>
      {#each matrix.variables as variable (variable.id)}<th scope="col">{variable.name}</th>{/each}
      {#each ucaTypes as type (type)}<th scope="col">{i18n.m.enums.ucaType[type]}</th>{/each}
    </tr></thead>
    <tbody>
      {#if spacerTop}<tr aria-hidden="true"><td colspan={matrix.variables.length + ucaTypes.length} style:height={`${spacerTop}px`} class="virtual-spacer"></td></tr>{/if}
      {#each virtualRows as item (item.key)}
        {@const row = matrix.rows[item.index]}
        {#if row}
          <tr data-index={item.index} use:measure>
            {#each matrix.variables as variable (variable.id)}
              <td>{variable.values.find((value) => value.id === row.context[variable.id])?.value}</td>
            {/each}
            {#each row.cells as cell, column (column)}
              {@const marks = cell.marks.map((mark) => mark.code).join(', ')}
              <td class:contradiction={cell.contradiction}>
                <button type="button" class="matrix-cell" onclick={() => select(ucaTypes[column], row.context)}
                  aria-label={m.cell(i18n.m.enums.ucaType[ucaTypes[column]], i18n.formatNumber(item.index + 1), cell.contradiction, marks || m.unmarked)}>
                  {marks || m.mark}
                </button>
              </td>
            {/each}
          </tr>
        {/if}
      {/each}
      {#if spacerBottom}<tr aria-hidden="true"><td colspan={matrix.variables.length + ucaTypes.length} style:height={`${spacerBottom}px`} class="virtual-spacer"></td></tr>{/if}
    </tbody>
  </table>
</div>

<style>
  .matrix-scroll { max-height: 520px; }
  .matrix { table-layout: fixed; width: max-content; min-width: 100%; }
  .matrix th { position: sticky; top: 0; z-index: 1; min-width: 124px; width: 138px; }
  .matrix td { min-width: 124px; width: 138px; padding: .3rem; vertical-align: middle; }
  .matrix td.virtual-spacer { padding: 0; border: 0; }
  .matrix td.contradiction { background: var(--contradiction); }
  .matrix-cell { min-height: 2.1rem; width: 100%; border-radius: 5px; text-align: center; color: var(--matrix-ink); font-size: .83rem; overflow-wrap: anywhere; }
  .matrix-cell:hover { background: var(--matrix-hover); }
</style>
