// Temperature rescales a completed example distribution. Rounding applies only
// to the displayed percentages. The sampler uses the unrounded distribution.
export function distribution(candidates, temperature) {
  const powers = candidates.map((c) => (c.weight / 100) ** (1 / temperature))
  const total = powers.reduce((sum, value) => sum + value, 0)
  return powers.map((value) => value / total)
}

export function atTemperature(frame, temperature) {
  if (!frame || temperature === 1) return frame
  const exact = distribution(frame.candidates, temperature).map((p) => p * 100)
  const weights = exact.map(Math.floor)
  const order = exact
    .map((n, i) => ({ i, remainder: n - weights[i] }))
    .sort((a, b) => b.remainder - a.remainder)
  const spare = 100 - weights.reduce((sum, value) => sum + value, 0)
  for (const { i } of order.slice(0, spare)) weights[i]++
  return {
    ...frame,
    candidates: frame.candidates.map((c, i) => ({
      ...c,
      weight: weights[i],
      belowOne: weights[i] === 0 && c.weight > 0,
    })),
  }
}

export function sampleCandidate(frame, temperature, draw) {
  const probabilities = distribution(frame.candidates, temperature)
  let sum = 0
  for (const [i, p] of probabilities.entries()) {
    sum += p
    if (draw < sum) return frame.candidates[i].text
  }
  return frame.candidates.at(-1).text
}

export const percent = (candidate) => (candidate.belowOne ? '<1%' : candidate.weight + '%')
