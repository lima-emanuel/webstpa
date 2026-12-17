<script module lang="ts">
  let activeModals = $state(0);

  export function hasOpenModal() {
    return activeModals > 0;
  }
</script>

<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { onMount, type Snippet } from 'svelte';
  import { Dialog } from 'bits-ui';
  import Icon from './Icon.svelte';

  const i18n = useI18n();
  let { title, close, children, wide = false, drawer = false }: {
    title: string; close: () => void; children: Snippet; wide?: boolean; drawer?: boolean;
  } = $props();

  onMount(() => {
    activeModals++;
    return () => { activeModals--; };
  });
</script>

<Dialog.Root bind:open={() => true, (open) => { if (!open) close(); }}>
  <Dialog.Portal>
    <Dialog.Overlay class="dialog-backdrop" />
    <Dialog.Content class={`dialog ${wide ? 'wide' : ''} ${drawer ? 'drawer' : ''}`} interactOutsideBehavior="ignore">
      <header class="dialog-header">
        <Dialog.Title level={2}>{title}</Dialog.Title>
        <Dialog.Close class="icon-button" aria-label={i18n.m.common.closeDialog}><Icon name="close" /></Dialog.Close>
      </header>
      <div class="dialog-content">{@render children()}</div>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
