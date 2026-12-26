<script setup>
import { inject } from 'vue'
import { formatValue } from '../state/lesson.js'
const inspector=inject('exhibitInspector',null)
defineProps({ values: { type: Array, required: true }, scale: { type: Number, default: 1 } })
</script>
<template>
  <div class="vector-bars" aria-label="用彩条看数字">
    <div v-for="(v,i) in values" :key="i" :class="{ neg: v < 0, zero: v === 0 }">
      <button v-if="inspector?.canInspect" class="probe" type="button"
        :aria-label="'查看第 '+(i+1)+' 个数，'+formatValue(v)"
        :aria-pressed="inspector.activeIndex===i" @click="inspector.inspect(i)"></button>
      <small>第 {{ i + 1 }} 个</small>
      <div class="axis"><i :style="{height: Math.abs(v) / scale * 48 + '%'}"></i></div>
      <b>{{ v === 0 ? '0' : formatValue(v) }}</b>
    </div>
  </div>
</template>
