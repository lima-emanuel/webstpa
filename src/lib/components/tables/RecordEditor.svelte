<script lang="ts">
  import Modal from '#lib/components/layout/Modal.svelte';
  import type { Editor, Values } from './editor';

  let { editor, close }: { editor: Editor; close: () => void } = $props();
  let fields = $state<Values>({});
  $effect.pre(() => {
    fields = Object.fromEntries(editor.fields.map(({ name, kind, options }) => [name, editor.initial?.[name] ??
      (kind === 'multi' ? [] : kind === 'checkbox' ? false : kind === 'select' ? options?.[0]?.value ?? '' : '')]));
  });
  let busy = $state(false);
  let deleting = $state(false);
  let error = $state('');

  async function submit(remove = false) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      if (remove) await editor.remove?.();
      else await editor.save($state.snapshot(fields));
      close();
    } catch (failure) {
      error = failure instanceof Error ? failure.message : String(failure);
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
          {#if !field.options?.length}<p class="muted">No available items.</p>{/if}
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
    {#if deleting}<p class="callout error">Delete this item and its dependent links or records? This cannot be undone.</p>{/if}
    <div class="dialog-actions">
      {#if editor.remove}
        <button type="button" class="danger subtle" disabled={busy}
          onclick={() => { if (deleting) void submit(true); else deleting = true; }}>{deleting ? 'Confirm delete' : 'Delete'}</button>
      {/if}
      <div class="spacer"></div>
      <button type="button" class="secondary" onclick={close} disabled={busy}>Cancel</button>
      <button type="submit" class="primary" disabled={busy || deleting}>{busy ? 'Saving…' : editor.submit ?? 'Save'}</button>
    </div>
  </form>
</Modal>
