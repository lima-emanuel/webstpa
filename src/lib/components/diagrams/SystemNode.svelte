<script lang="ts">
  import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';
  import type { Row } from '#lib/domain/stpa-schema.js';
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import Icon from '../layout/Icon.svelte';

  type SystemNode = Node<{ component: Row<'components'>; dfd: boolean }, 'system'>;
  const i18n = useI18n();
  const m = $derived(i18n.m.graph);
  let { data, selected = false }: NodeProps<SystemNode> = $props();
</script>

<Handle type="target" position={Position.Left} id="in" />
<div class="system-node" class:selected class:external={data.component.is_external} data-kind={data.component.kind}>
  <div><Icon name={data.component.kind === 'controller' ? 'nodes' : 'activity'} size={15} />
    <small>{data.dfd ? data.component.dfd_kind ? i18n.m.enums.dfdKind[data.component.dfd_kind] : m.unmapped
      : i18n.m.enums.componentKind[data.component.kind]}</small></div>
  <strong>{data.component.name}</strong>
  {#if data.component.is_human || data.component.is_external}<span>{data.component.is_human ? m.human : ''}{data.component.is_human && data.component.is_external ? ' · ' : ''}{data.component.is_external ? m.external : ''}</span>{/if}
</div>
<Handle type="source" position={Position.Right} id="out" />

<style>
  .system-node { width: 178px; min-height: 72px; padding: .49rem .63rem; background: var(--node-surface); border: 1.5px solid var(--node-border); border-radius: 8px; color: var(--graph-ink); box-shadow: 0 3px 8px var(--node-shadow); }
  .system-node.selected { outline: 3px solid var(--node-selection); }
  .system-node.external { border-style: dashed; }
  .system-node[data-kind="controller"] { background: var(--node-controller); border-color: var(--node-controller-border); }
  .system-node[data-kind="actuator"] { background: var(--node-actuator); border-color: var(--node-actuator-border); }
  .system-node[data-kind="sensor"] { background: var(--node-sensor); border-color: var(--node-sensor-border); }
  .system-node div { display: flex; align-items: center; gap: .34rem; color: var(--graph-accent); }
  small { font-size: .72rem; font-weight: 650; }
  strong { display: block; overflow-wrap: anywhere; font-size: .9rem; margin-top: .15rem; }
  span { display: block; font-size: .72rem; color: var(--graph-muted); }
</style>
