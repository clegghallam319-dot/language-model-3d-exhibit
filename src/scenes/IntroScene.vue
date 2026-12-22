<script setup>
import TomatoIcon from './TomatoIcon.vue'
defineProps({ lesson: { type: Object, required: true } })
defineEmits(['start'])
</script>

<template>
  <section class="intro-scene">
    <div class="intro-copy">
      <div class="kicker"><TomatoIcon />跟小番茄一起玩</div>
      <h1>AI 是怎么<br><span>回答问题</span>的？</h1>
      <p>有番茄、鸡蛋和面条，你会做什么？<br>人工智能（AI）可能会说“做一碗面”。这句话是怎么拼出来的呢？</p>
      <button class="start" type="button" @click="$emit('start')">点这里，开始玩 <span aria-hidden="true">→</span></button>
    </div>
    <div class="kitchen">
      <p class="question-bubble">{{ lesson.question }}</p>
      <svg class="bowl" viewBox="0 0 400 280" role="img" aria-label="一碗番茄鸡蛋面">
        <defs>
          <linearGradient id="lm-broth" x2="0.1" y2="1"><stop stop-color="#f19b44"/><stop offset="1" stop-color="#ffca68"/></linearGradient>
          <linearGradient id="lm-bowl" x2="0.7" y2="0.8"><stop stop-color="#fbfff4"/><stop offset="1" stop-color="#a1ddcf"/></linearGradient>
        </defs>
        <ellipse cx="201" cy="242" rx="127" ry="20" fill="#0d1e29" opacity=".55"/>
        <g stroke="#ffc682" stroke-width="7" stroke-linecap="round"><path d="m204 136 154-112"/><path d="m222 139 157-96"/></g>
        <g stroke="#0a3442" stroke-width="4" stroke-linejoin="round">
          <rect x="141" y="216" width="118" height="28" rx="13" fill="#95d8c8"/>
          <path d="M48 123C61 272 339 272 352 123Z" fill="url(#lm-bowl)"/>
          <path d="M54 151C83 216 316 216 346 151L338 174C291 232 108 232 62 173Z" fill="#31ac9b" stroke="none"/>
          <ellipse cx="200" cy="124" rx="152" ry="59" fill="#fff8e2"/>
          <ellipse cx="200" cy="126" rx="138" ry="46" fill="url(#lm-broth)"/>
          <g fill="none" stroke="#fff0a6" stroke-width="7" stroke-linecap="round">
            <path d="M108 141c25-46 69 31 118-4s72 9 78-20M121 152c26-29 66 24 109-3s60 4 76-15"/>
            <path d="M99 129c30-49 78 27 119-4s54-16 73-20M131 105c43-26 51 33 101-9"/>
          </g>
          <g transform="rotate(-19 139 107)">
            <ellipse cx="133" cy="108" rx="52" ry="33" fill="#fffbe3"/><ellipse cx="137" cy="109" rx="24" ry="21" fill="#ffbd36" stroke="#ea8e2d"/>
            <path d="M124 104q3-7 10-7" fill="none" stroke="#fff5cb" stroke-linecap="round"/>
          </g>
          <path d="M220 110c0-44 75-57 89-2Z" fill="#fc6748"/><path d="M229 110q29-32 64-1" fill="#ffb284" stroke="#e04f39"/>
          <path d="M253 146c-8-31 40-56 65-29Z" fill="#fd7852"/><path d="M263 141q12-28 44-20" fill="#ffb284" stroke="#e04f39"/>
          <g fill="#51be65" stroke="#24775c" stroke-width="2">
            <path d="m189 89 14-4 3 9-14 4zM167 138l15 5-3 8-15-5zM213 139l10-6 4 7-10 6zM88 129l10-5 4 6-10 5z"/>
          </g>
        </g>
        <g stroke="#b8fbde" stroke-width="5" opacity=".65" stroke-linecap="round" fill="none">
          <path d="M151 58c14-19-16-21-2-39M195 63c21-23-25-28-3-55M234 57c13-15-16-23-1-38"/>
        </g>
        <g fill="#ffe296"><path d="m49 47 4 13 13 4-13 4-4 13-4-13-13-4 13-4Zm307 137 4 12 12 4-12 4-4 12-4-12-12-4 12-4Z"/></g>
      </svg>
      <p class="answer-bubble"><small>回答示例</small>{{ lesson.answer }}</p>
    </div>
  </section>
</template>
