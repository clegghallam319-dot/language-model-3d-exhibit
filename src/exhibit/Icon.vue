<script setup>
defineProps({ name: String })
const paths = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  chevron: 'm9 6 6 6-6 6',
  rotate: 'M5 7c-2 1-3 2.6-3 4 0 3.3 4.5 6 10 6s10-2.7 10-6c0-3-3.6-5.5-8.5-5.9M9 14l3 3-3 3',
  reset: 'M3 5v6h6m-6-1a9 9 0 1 1 1.8 8',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  home: 'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',
  full: 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  shrink: 'M8 4v5H3m13-5v5h5M8 20v-5H3m13 5v-5h5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.6 2.55C12 12.45 12 13 12 14m0 3h.01',
  close: 'M5 5l14 14M5 19 19 5',
  stack: 'M2 7 12 2l10 5-10 5L2 7Zm0 5 10 5 10-5m-20 5 10 5 10-5',
  box: 'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',
  user: 'M16.25 7a4.25 4.25 0 1 1-8.5 0 4.25 4.25 0 1 1 8.5 0M4 21a8 6 0 0 1 16 0',
  sparkle:
    'M11 3c.7 6.4 2.6 8.3 9 9-6.4.7-8.3 2.6-9 9-.7-6.4-2.6-8.3-9-9 6.4-.7 8.3-2.6 9-9ZM19 2v5m-2.5-2.5h5',
  mouse: 'M19 9a7 7 0 1 0-14 0v6a7 7 0 1 0 14 0V9ZM12 6v4',
  play: 'M6 3 20 12 6 21Z',
  pause: 'M8 5v14M16 5v14',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6M12 7h.01',
}
</script>
<template>
  <svg
    class="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name]" />
  </svg>
</template>
