<script lang="ts">
  import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';
  import type { Row } from '#lib/domain/stpa-schema.js';
  import { readable } from '#lib/domain/uca-matrix.js';
  import Icon from '../layout/Icon.svelte';

  type SystemNode = Node<{ component: Row<'components'>; dfd: boolean }, 'system'>;
  let { data, selected = false }: NodeProps<SystemNode> = $props();
</script>

<Handle type="target" position={Position.Left} id="in" />
<div class="system-node" class:selected class:external={data.component.is_external} data-kind={data.component.kind}>
  <div><Icon name={data.component.kind === 'controller' ? 'nodes' : 'activity'} size={15} />
    <small>{readable(data.dfd ? data.component.dfd_kind ?? 'unmapped' : data.component.kind)}</small></div>
  <strong>{data.component.name}</strong>
  {#if data.component.is_human || data.component.is_external}<span>{data.component.is_human ? 'Human' : ''}{data.component.is_human && data.component.is_external ? ' · ' : ''}{data.component.is_external ? 'External' : ''}</span>{/if}
</div>
<Handle type="source" position={Position.Right} id="out" />

<style>
  .system-node { width: 178px; min-height: 72px; padding: .49rem .63rem; background: #fff; border: 1.5px solid #8ba9ac; border-radius: 8px; color: #233c43; box-shadow: 0 3px 8px #1a424116; }
  .system-node.selected { outline: 3px solid #7dd8c0; }
  .system-node.external { border-style: dashed; }
  .system-node[data-kind="controller"] { background: #e9f6f2; border-color: #5b9c8b; }
  .system-node[data-kind="actuator"] { background: #f6f0fb; border-color: #a89abd; }
  .system-node[data-kind="sensor"] { background: #eff4fe; border-color: #91a8c7; }
  .system-node div { display: flex; align-items: center; gap: .34rem; color: #35645e; }
  small { font-size: .72rem; font-weight: 650; text-transform: capitalize; }
  strong { display: block; overflow-wrap: anywhere; font-size: .9rem; margin-top: .15rem; }
  span { display: block; font-size: .72rem; color: #526871; }
</style>
