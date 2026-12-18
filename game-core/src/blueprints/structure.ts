// Preview format only. Local coordinates are thousandths of one preview cell.
// A part is a square tier (equal top and base widths give a box).
export type Part = readonly [
  surface: string,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  topWidth: number,
]
export type Blueprint = { readonly format: 'tiers/1'; readonly parts: readonly Part[] }

function isPart(value: unknown): value is Part {
  return (
    Array.isArray(value) &&
    value.length === 8 &&
    typeof value[0] === 'string' &&
    /^[a-z][a-z0-9-]*:[a-z][a-z0-9-]{0,47}$/.test(value[0]) &&
    value[0].length <= 80 &&
    value.slice(1).every((n) => Number.isInteger(n) && Math.abs(n) <= 64000) &&
    value[4] > 0 &&
    value[5] > 0 &&
    value[6] > 0 &&
    value[7] >= 0
  )
}

export function parseBlueprint(text: string): Blueprint {
  if (text.length > 65536) throw Error('Blueprint too large')
  const plan = JSON.parse(text)
  if (
    plan?.format !== 'tiers/1' ||
    Object.keys(plan).length !== 2 ||
    !Array.isArray(plan.parts) ||
    !plan.parts.length ||
    plan.parts.length > 512 ||
    !plan.parts.every(isPart)
  )
    throw Error('Invalid blueprint')
  return { format: plan.format, parts: plan.parts }
}

export function expandBlueprint(plan: Blueprint) {
  return plan.parts.map(([surface, x, y, z, w, h, d, top]) => ({
    surface,
    x: x / 1000,
    y: y / 1000,
    z: z / 1000,
    width: w / 1000,
    height: h / 1000,
    depth: d / 1000,
    topWidth: top / 1000,
  }))
}
