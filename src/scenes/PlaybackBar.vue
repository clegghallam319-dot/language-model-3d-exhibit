<script setup>
import { computed } from 'vue'
const props = defineProps({ interaction: { type: Object, required: true } })
const progress = computed(() => props.interaction.progress.value)
const playing = computed(() => props.interaction.state.isPlaying)
const end = computed(() => progress.value.index === progress.value.max)
const send = action => props.interaction.dispatch(action)
</script>

<template>
  <div v-if="progress" class="playback" aria-label="播放控制" role="group">
    <button type="button" class="primary" @click="send(playing ? 'pause' : end ? 'replay' : 'play')">
      <svg v-if="playing" viewBox="0 0 16 16"><path d="M3 2h4v12H3z M9 2h4v12H9z"/></svg>
      <svg v-else viewBox="0 0 16 16"><path d="M3 1.6 14 8 3 14.4Z"/></svg>
      {{ playing ? '暂停' : end ? '重新播放' : progress.index ? '继续播放' : '自动播放' }}
    </button>
    <button type="button" :disabled="!progress.index" @click="send('step-back')">退一步</button>
    <button type="button" class="forward" :disabled="end" @click="send('step-forward')">{{ interaction.state.stepId === 'output' ? '接一块' : '走一步' }}</button>
  </div>
</template>
