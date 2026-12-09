import { getMessages } from '../i18n/catalog';
import type { Locale } from '../i18n/types';
import { getNodesBounds, getViewportForBounds, type Node } from '@xyflow/svelte';
import { toPng } from 'html-to-image';
import { systemComponent } from '../domain/control-structure-checker';
import type { Tables } from '../domain/stpa-schema';

export async function captureDiagram(graph: HTMLElement, data: Tables, locale: Locale = 'en') {
  const viewport = graph.querySelector<HTMLElement>('.svelte-flow__viewport');
  if (!viewport) throw new Error(getMessages(locale).reports.captureUnavailable);
  const drawn = new Map(Array.from(viewport.querySelectorAll<HTMLElement>('.svelte-flow__node'))
    .map((element) => [element.getAttribute('data-id'), element]));
  const nodes: Node[] = data.components.filter(systemComponent).map((component, index) => {
    const layout = JSON.parse(component.ui_json) as { x?: number; y?: number; width?: number; height?: number };
    const box = drawn.get(component.id);
    return {
      id: component.id, data: {},
      position: { x: layout.x ?? (index % 3) * 246, y: layout.y ?? Math.floor(index / 3) * 156 },
      width: box?.offsetWidth || layout.width || 178, height: box?.offsetHeight || layout.height || 72
    };
  });
  if (!nodes.length) return;
  const bounds = getNodesBounds(nodes);
  const width = 1200;
  const height = Math.min(1300, Math.max(480, Math.ceil(width * bounds.height / Math.max(1, bounds.width))));
  const { x, y, zoom } = getViewportForBounds(bounds, width, height, .005, 3, .22);
  return toPng(viewport, {
    width, height, pixelRatio: 1, skipFonts: true, backgroundColor: '#f7fbfa',
    style: { width: `${width}px`, height: `${height}px`, transform: `translate(${x}px, ${y}px) scale(${zoom})` }
  });
}
