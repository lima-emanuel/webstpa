<script lang="ts">
  import { Background, Controls, MarkerType, SvelteFlow, type Connection, type Edge, type Node, type XYPosition } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import { systemComponent, linkKind } from '#lib/domain/control-structure-checker.js';
  import { strideLinks } from '#lib/domain/stride-engine.js';
  import type { Row, Tables } from '#lib/domain/stpa-schema.js';
  import SystemNode from './SystemNode.svelte';

  type Component = Row<'components'>;
  type Link = Row<'component_links'>;
  type GraphNode = Node<{ component: Component; dfd: boolean }, 'system'>;
  let { data, dfd = false, readOnly = false, activeLink, onNode, onLink, onConnect, onMove, element = $bindable() }: {
    data: Tables; dfd?: boolean; readOnly?: boolean; activeLink?: string;
    onNode?: (id: string) => void; onLink?: (id: string) => void; onConnect?: (connection: Connection) => void;
    onMove?: (nodes: { id: string; position: XYPosition; width?: number; height?: number }[]) => void;
    element?: HTMLDivElement;
  } = $props();
  let nodes = $state.raw<GraphNode[]>([]);
  let edges = $state.raw<Edge[]>([]);
  const nodeTypes = { system: SystemNode };
  const flowId = $props.id();
  $effect(() => {
    const links: Link[] = dfd ? strideLinks(data) : data.component_links;
    const ids = new Set(links.flatMap((link) => [link.source_id, link.target_id]));
    const visibleNodes = data.components.filter((component) => systemComponent(component) && (!dfd || ids.has(component.id)))
      .map((component, index) => {
        const layout = JSON.parse(component.ui_json) as Partial<XYPosition>;
        return {
          id: component.id, type: 'system' as const, data: { component, dfd },
          position: { x: layout.x ?? (index % 3) * 246, y: layout.y ?? Math.floor(index / 3) * 156 }
        };
      });
    nodes = visibleNodes;
    const nodesPresent = new Set(visibleNodes.map((node) => node.id));
    edges = links.filter((link) => nodesPresent.has(link.source_id) && nodesPresent.has(link.target_id)).map((link) => {
      const kind = linkKind(data, link);
      const selected = activeLink === link.id;
      const color = link.is_trust_boundary ? '#b53639' : kind === 'physical' ? '#79898c' : '#297d72';
      const label = link.label || (link.is_trust_boundary ? 'Trust boundary' : kind === 'physical' ? 'Energy' : kind === 'empty' ? 'No signals' : '');
      const handles = JSON.parse(link.ui_json) as { sourceHandle?: string; targetHandle?: string };
      return {
        id: link.id, source: link.source_id, target: link.target_id,
        sourceHandle: handles.sourceHandle ?? 'out', targetHandle: handles.targetHandle ?? 'in',
        label, selected,
        style: `stroke:${color};stroke-width:${selected ? 3 : 2};${kind === 'physical' ? 'stroke-dasharray:5 4' : ''}`,
        markerEnd: { type: MarkerType.ArrowClosed, color }, type: 'smoothstep'
      };
    });
  });
</script>

<div class="control-graph" bind:this={element} aria-label={dfd ? 'Data flow diagram' : 'Control structure diagram'}>
  <SvelteFlow id={flowId} bind:nodes bind:edges {nodeTypes} fitView fitViewOptions={{ padding: .22 }}
    minZoom={.08} maxZoom={2} deleteKey={null} nodesDraggable={!readOnly && Boolean(onMove)}
    nodesConnectable={!readOnly && Boolean(onConnect)} onconnect={onConnect} elementsSelectable={!readOnly}
    onnodeclick={({ node }) => onNode?.(node.id)}
    onedgeclick={({ edge }) => onLink?.(edge.id)}
    onnodedragstop={({ nodes: moved }) => onMove?.(moved.map((node) => ({
      id: node.id, position: node.position, width: node.measured?.width, height: node.measured?.height
    })))}>
    <Background gap={18} size={1.1} patternColor="#cbdedc" />
    {#if !readOnly}<Controls showLock={false} />{/if}
  </SvelteFlow>
  {#if !nodes.length}<p class="graph-empty">{dfd ? 'No eligible signal links to display.' : 'Add components to draw the control structure.'}</p>{/if}
</div>

<style>
  .control-graph { height: 380px; background: #f7fbfa; border: 1px solid var(--line); border-radius: 8px; position: relative; overflow: hidden; }
  .graph-empty { position: absolute; inset: 45% .6rem auto; text-align: center; color: #526871; pointer-events: none; }
</style>
