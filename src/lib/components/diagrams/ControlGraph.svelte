<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { useTheme } from '#lib/theme.svelte.js';
  import { Background, Controls, MarkerType, SvelteFlow, type AriaLabelConfig, type Connection, type Edge, type Node, type XYPosition } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import { systemComponent, linkKind, linkLabel } from '#lib/domain/control-structure-checker.js';
  import { strideLinks } from '#lib/domain/stride-engine.js';
  import type { Row, Tables } from '#lib/domain/stpa-schema.js';
  import SystemNode from './SystemNode.svelte';

  type Component = Row<'components'>;
  type Link = Row<'component_links'>;
  type GraphNode = Node<{ component: Component; dfd: boolean }, 'system'>;
  let { data, dfd = false, readOnly = false, forceLight = false, activeLink, onNode, onLink, onConnect, onMove, element = $bindable() }: {
    data: Tables; dfd?: boolean; readOnly?: boolean; forceLight?: boolean; activeLink?: string;
    onNode?: (id: string) => void; onLink?: (id: string) => void; onConnect?: (connection: Connection) => void;
    onMove?: (nodes: { id: string; position: XYPosition; width?: number; height?: number }[]) => void;
    element?: HTMLDivElement;
  } = $props();
  const i18n = useI18n();
  const m = $derived(i18n.m.graph);
  const theme = useTheme();
  const effectiveTheme = $derived(forceLight ? 'light' : theme.current);
  const colors = $derived(effectiveTheme === 'dark'
    ? { boundary: '#e78688', physical: '#9aaeb3', signal: '#61ceb9' }
    : { boundary: '#b53639', physical: '#79898c', signal: '#297d72' });
  const ariaLabelConfig = $derived<Partial<AriaLabelConfig>>({
    'node.a11yDescription.default': m.nodeKeys,
    'node.a11yDescription.keyboardDisabled': `${m.nodeKeys} ${m.moveKeys}`,
    'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) => m.moved(direction, i18n.formatNumber(x), i18n.formatNumber(y)),
    'edge.a11yDescription.default': m.edgeKeys,
    'controls.ariaLabel': m.controls,
    'controls.zoomIn.ariaLabel': m.zoomIn,
    'controls.zoomOut.ariaLabel': m.zoomOut,
    'controls.fitView.ariaLabel': m.fit,
    'handle.ariaLabel': m.handle
  });
  let nodes = $state.raw<GraphNode[]>([]);
  let edges = $state.raw<Edge[]>([]);
  const nodeTypes = { system: SystemNode };
  const flowId = $props.id();
  const links = $derived<Link[]>(dfd ? strideLinks(data) : data.component_links);
  const visibleNodes = $derived.by(() => {
    const ids = new Set(links.flatMap((link) => [link.source_id, link.target_id]));
    return data.components.filter((component) => systemComponent(component) && (!dfd || ids.has(component.id)))
      .map((component, index) => {
        const layout = JSON.parse(component.ui_json) as Partial<XYPosition>;
        return {
          id: component.id, type: 'system' as const, data: { component, dfd },
          position: { x: layout.x ?? (index % 3) * 246, y: layout.y ?? Math.floor(index / 3) * 156 }
        };
      });
  });
  $effect(() => { nodes = visibleNodes; });
  $effect(() => {
    const nodesPresent = new Set(visibleNodes.map((node) => node.id));
    edges = links.filter((link) => nodesPresent.has(link.source_id) && nodesPresent.has(link.target_id)).map((link) => {
      const kind = linkKind(data, link);
      const selected = activeLink === link.id;
      const color = link.is_trust_boundary ? colors.boundary : kind === 'physical' ? colors.physical : colors.signal;
      const label = link.label || (link.is_trust_boundary ? m.trustBoundary : kind === 'physical' ? m.energy : kind === 'empty' ? m.noSignals : '');
      const handles = JSON.parse(link.ui_json) as { sourceHandle?: string; targetHandle?: string };
      return {
        id: link.id, source: link.source_id, target: link.target_id,
        sourceHandle: handles.sourceHandle ?? 'out', targetHandle: handles.targetHandle ?? 'in',
        label, selected,
        ariaLabel: label ? `${linkLabel(data, link, i18n.locale)} · ${label}` : linkLabel(data, link, i18n.locale),
        style: `stroke:${color};stroke-width:${selected ? 3 : 2};${kind === 'physical' ? 'stroke-dasharray:5 4' : ''}`,
        markerEnd: { type: MarkerType.ArrowClosed, color }, type: 'smoothstep'
      };
    });
  });
</script>

<div class="control-graph" data-theme={effectiveTheme} data-force-light={forceLight || undefined} bind:this={element} role="region" aria-label={dfd ? m.dfd : m.structure}>
  <SvelteFlow id={flowId} colorMode={effectiveTheme} {ariaLabelConfig} bind:nodes bind:edges {nodeTypes} fitView fitViewOptions={{ padding: .22 }}
    minZoom={.08} maxZoom={2} deleteKey={null} nodesDraggable={!readOnly && Boolean(onMove)}
    nodesConnectable={!readOnly && Boolean(onConnect)} onconnect={onConnect} elementsSelectable={!readOnly}
    onnodeclick={({ node }) => onNode?.(node.id)}
    onedgeclick={({ edge }) => onLink?.(edge.id)}
    onnodedragstop={({ nodes: moved }) => onMove?.(moved.map((node) => ({
      id: node.id, position: node.position, width: node.measured?.width, height: node.measured?.height
    })))}>
    <Background gap={18} size={1.1} patternColor="var(--graph-dots)" />
    {#if !readOnly}<Controls showLock={false} />{/if}
  </SvelteFlow>
  {#if !nodes.length}<p class="graph-empty">{dfd ? m.noLinks : m.empty}</p>{/if}
</div>

<style>
  .control-graph {
    --graph-surface: #f7fbfa;
    --graph-dots: #cbdedc;
    --graph-ink: #233c43;
    --graph-muted: #526871;
    --graph-accent: #35645e;
    --graph-control: #fefefe;
    --graph-control-hover: #edf6f4;
    --graph-control-border: #ccdadd;
    --node-surface: #fff;
    --node-border: #8ba9ac;
    --node-controller: #e9f6f2;
    --node-controller-border: #5b9c8b;
    --node-actuator: #f6f0fb;
    --node-actuator-border: #a89abd;
    --node-sensor: #eff4fe;
    --node-sensor-border: #91a8c7;
    --node-selection: #7dd8c0;
    --node-shadow: #1a424116;

    height: 380px; background: var(--graph-surface); border: 1px solid var(--line);
    border-radius: 8px; position: relative; overflow: hidden;
  }
  .control-graph[data-theme="dark"] {
    --graph-surface: #101d21;
    --graph-dots: #335158;
    --graph-ink: var(--ink);
    --graph-muted: var(--muted);
    --graph-accent: var(--teal-dark);
    --graph-control: var(--surface-raised);
    --graph-control-hover: var(--secondary-hover);
    --graph-control-border: var(--secondary-border);
    --node-surface: #1e3137;
    --node-border: #64848b;
    --node-controller: #193b35;
    --node-controller-border: #6da99b;
    --node-actuator: #352d42;
    --node-actuator-border: #9b88b7;
    --node-sensor: #23374a;
    --node-sensor-border: #829ebd;
    --node-selection: #91dfd0;
    --node-shadow: #0006;
  }
  .control-graph :global(.svelte-flow) {
    --xy-background-color: var(--graph-surface);
    --xy-controls-button-background-color: var(--graph-control);
    --xy-controls-button-background-color-hover: var(--graph-control-hover);
    --xy-controls-button-color: var(--graph-ink);
    --xy-controls-button-color-hover: var(--graph-ink);
    --xy-controls-button-border-color: var(--graph-control-border);
    --xy-edge-label-background-color: var(--graph-surface);
    --xy-edge-label-color: var(--graph-ink);
    --xy-attribution-background-color: var(--graph-control);
    --xy-handle-background-color: var(--graph-accent);
    --xy-handle-border-color: var(--node-surface);
    --xy-connectionline-stroke: var(--graph-accent);
  }
  .control-graph :global(.svelte-flow__attribution a) { color: var(--graph-muted); }
  .graph-empty { position: absolute; inset: 45% .6rem auto; text-align: center; color: var(--graph-muted); pointer-events: none; }
</style>
