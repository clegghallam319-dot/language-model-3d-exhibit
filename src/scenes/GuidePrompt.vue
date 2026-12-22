<script setup>
defineProps({ demo: Boolean })
defineEmits(['demo'])
</script>
<template>
  <div class="guide-prompt">
    <p aria-live="polite" aria-atomic="true"><slot /></p>
    <button v-if="demo" class="demo" type="button" @click="$emit('demo')">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.6 14 8 3 14.4Z" fill="currentColor"/></svg>
      看示范
    </button>
  </div>
</template>
