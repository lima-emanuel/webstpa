<script lang="ts">
  let { name, size = 19 }: { name: string; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if name === 'brand'}<path d="M6 6h12l-6 12L6 6Z"/><circle cx="6" cy="6" r="2.4" fill="currentColor"/><circle cx="18" cy="6" r="2.4" fill="currentColor"/><circle cx="12" cy="18" r="2.4" fill="currentColor"/>
  {:else if name === 'workspace'}<rect x="3" y="4" width="7" height="7" rx="1.4"/><rect x="14" y="4" width="7" height="7" rx="1.4"/><rect x="3" y="15" width="7" height="6" rx="1.4"/><rect x="14" y="15" width="7" height="6" rx="1.4"/>
  {:else if name === 'folder'}<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 10h18"/>
  {:else if name === 'list'}<path d="M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5"/>
  {:else if name === 'panel'}<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M9 4v16m7-11-3 3 3 3"/>
  {:else if name === 'book'}<path d="M12 6v15m0-15c-2-2-6-3-9-2v15c3-1 7 0 9 2 2-2 6-3 9-2V4c-3-1-7 0-9 2Z"/>
  {:else if name === 'help'}<circle cx="12" cy="12" r="9"/><path d="M9.1 9.1a3 3 0 0 1 5.8 1c0 1.9-2.9 2.3-2.9 4m0 3h.01"/>
  {:else if name === 'plus'}<path d="M12 5v14M5 12h14"/>
  {:else if name === 'upload'}<path d="M12 16V4m-4 4 4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>
  {:else if name === 'download'}<path d="M12 4v12m-4-4 4 4 4-4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>
  {:else if name === 'shield'}<path d="M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>
  {:else if name === 'disk'}<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>
  {:else if name === 'nodes'}<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5m-7 5v-5h14v5"/>
  {:else if name === 'heart'}<path d="M20 8a4.4 4.4 0 0 0-8-2 4.4 4.4 0 0 0-8 2c0 4 8 11 8 11s8-7 8-11Z"/><path d="M2 12h6l2-3 3 6 2-3h7"/>
  {:else if name === 'satellite'}<rect x="9" y="9" width="6" height="6" rx="1" transform="rotate(-45 12 12)"/><path d="m7 12-4-4 4-4 4 4m2 8 4 4 4-4-4-4m2-7 2-2M5 19l-2 2"/>
  {:else if name === 'drone'}<path d="m8 8 8 8M8 16l8-8"/><circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><circle cx="12" cy="12" r="2"/>
  {:else if name === 'activity'}<path d="M3 12h4l3-7 4 14 3-7h4"/><rect x="2.5" y="3" width="19" height="18" rx="3"/>
  {:else if name === 'file'}<path d="M6 3h8l4 4v14H6V3Zm8 0v5h4m-9 5h6m-6 4h6"/>
  {:else if name === 'close'}<path d="m6 6 12 12M18 6 6 18"/>
  {:else if name === 'check'}<path d="m5 12 4 4L19 6"/>
  {:else if name === 'search'}<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5"/>
  {:else if name === 'sun'}<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>
  {:else if name === 'moon'}<path d="M20.8 14.4A9 9 0 0 1 9.6 3.2a9 9 0 1 0 11.2 11.2Z"/>
  {:else if name === 'globe'}<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>
  {/if}
</svg>
