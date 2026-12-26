import { computed, ref, watch } from 'vue'

// Track changes in the displayed row, so a sentence tap, a 3D pick and a
// keyboard activation advance the same guide. Keep this out of the model data.
export function useEmbeddingGuide(session, active, detailMode, status) {
  const { state, selected, stepItems } = session
  const viewed = ref([])
  const inspected = ref(false)

  watch(
    [active, () => state.vectorExpanded, () => state.selectedItemId, detailMode],
    ([here, open, id, detail], [wasHere, wasOpen, previous, wasDetail]) => {
      if (!here) {
        viewed.value = []
        inspected.value = false
        return
      }
      if (detail) inspected.value = true
      if (!open) viewed.value = []
      else if (!wasHere || !wasOpen) viewed.value = [id]
      else if (!detail && !wasDetail && id !== previous && viewed.value.length < 3) {
        viewed.value.push(id)
      }
    },
    { immediate: true },
  )

  return computed(() => {
    if (!active.value || !state.vectorExpanded) return null
    const comparisons = Math.max(0, viewed.value.length - 1)
    const ready = status.value === 'ready'
    if (comparisons >= 2 || inspected.value) {
      return { free: true, comparisons, invite: ready && !inspected.value }
    }
    // Prefer a nearby food word, leaving enough room beside the raised card.
    const current = selected.value
    const options = stepItems.value.filter(t =>
      !viewed.value.includes(t.itemId) && t.itemId !== current.itemId && t.text.length > 1,
    )
    const distance = t => Math.abs(t.position - current.position)
    const target = options.filter(t => distance(t) >= 3)
      .sort((a, b) => distance(a) - distance(b))[0] ?? options[0]
    return { free: false, comparisons, target, ready }
  })
}
