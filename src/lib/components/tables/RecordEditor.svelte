<script lang="ts">
  import { untrack } from 'svelte';
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { localizeError } from '#lib/i18n/catalog.js';
  import Modal from '#lib/components/layout/Modal.svelte';
  import type { Editor, Values } from './editor';

  let { editor: buildEditor, close }: { editor: () => Editor; close: () => void } = $props();
  const editor = $derived(buildEditor());
  const i18n = useI18n();
  const m = $derived(i18n.m.recordEditor);
  let fields = $state<Values>({});
  $effect.pre(() => {
    // The factory changes on opening another record. Language changes only refresh the labels.
    const { fields: definitions, initial } = untrack(buildEditor);
    fields = Object.fromEntries(definitions.map(({ name, kind, options }) => [name, initial?.[name] ??
      (kind === 'multi' ? [] : kind === 'checkbox' ? false : kind === 'select' ? options?.[0]?.value ?? '' : '')]));
  });
  let busy = $state(false);
  let deleting = $state(false);
  let failure = $state.raw<unknown>('');
  const error = $derived(localizeError(failure, i18n.locale));

  async function submit(remove = false) {
    if (busy) return;
    busy = true;
    failure = '';
    try {
      if (remove) await editor.remove?.();
      else await editor.save($state.snapshot(fields));
      close();
    } catch (error) {
      failure = error;
    } finally {
      busy = false;
    }
  }
  const dialogId = $props.id();
</script>

<Modal title={editor.title} close={() => { if (!busy) close(); }}>
  {#if editor.message}<p class="callout">{editor.message}</p>{/if}
  {#if error}<p class="callout error" role="alert">{error}</p>{/if}
  <form class="form-stack" onsubmit={(event) => { event.preventDefault(); void submit(); }}>
    {#each editor.fields as field (field.name)}
      {@const id = `${dialogId}-${field.name}`}
      {#if field.kind === 'checkbox'}
        <label class="check-field"><input type="checkbox" checked={Boolean(fields[field.name])}
          onchange={(event) => fields[field.name] = event.currentTarget.checked} />{field.label}</label>
      {:else if field.kind === 'multi'}
        <fieldset>
          <legend>{field.label}</legend>
          {#if !field.options?.length}<p class="muted">{m.empty}</p>{/if}
          <div class="multi-options">
            {#each field.options ?? [] as option (option.value)}
              <label class="check-field"><input type="checkbox" checked={(fields[field.name] as string[] | undefined)?.includes(option.value)}
                onchange={(event) => {
                  const values = (fields[field.name] as string[] | undefined) ?? [];
                  fields[field.name] = event.currentTarget.checked ? [...values, option.value] : values.filter((item) => item !== option.value);
                }} />{option.label}</label>
            {/each}
          </div>
        </fieldset>
      {:else}
        <label for={id}>{field.label}</label>
        {#if field.kind === 'textarea'}
          <textarea {id} rows="3" required={field.required} value={String(fields[field.name] ?? '')}
            placeholder={field.placeholder ?? ''} oninput={(event) => fields[field.name] = event.currentTarget.value}></textarea>
        {:else if field.kind === 'select'}
          <select {id} required={field.required} value={String(fields[field.name] ?? '')}
            onchange={(event) => fields[field.name] = event.currentTarget.value}>
            {#each field.options ?? [] as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
          </select>
        {:else}
          <input {id} required={field.required} value={String(fields[field.name] ?? '')}
            placeholder={field.placeholder ?? ''} oninput={(event) => fields[field.name] = event.currentTarget.value} />
        {/if}
      {/if}
    {/each}
    {#if deleting}<p class="callout error">{m.deleteWarning}</p>{/if}
    <div class="dialog-actions">
      {#if editor.remove}
        <button type="button" class="danger subtle" disabled={busy}
          onclick={() => { if (deleting) void submit(true); else deleting = true; }}>{deleting ? m.confirmDelete : i18n.m.common.delete}</button>
      {/if}
      <div class="spacer"></div>
      <button type="button" class="secondary" onclick={close} disabled={busy}>{i18n.m.common.cancel}</button>
      <button type="submit" class="primary" disabled={busy || deleting}>{busy ? m.saving : editor.submit ?? i18n.m.common.save}</button>
    </div>
  </form>
</Modal>
