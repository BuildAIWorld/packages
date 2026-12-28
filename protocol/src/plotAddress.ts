import { checkPoint, coordinateOffset } from './coordinates.js'

const alphabet = '0123456789bcdefghjkmnpqrstuvwxyz'

// Interleave high bits first, x then z. Only the current five-bit group
// enters the accumulator, so JS bitwise operations never truncate the code.
export function plotCode(x: number, z: number): string {
  checkPoint(x, z)
  const axes = [x + coordinateOffset, z + coordinateOffset]
  let code = ''
  for (let group = 0; group < 8; group++) {
    let digit = 0
    for (let i = 0; i < 5; i++) {
      const bit = 5 * group + i
      digit = digit * 2 + ((axes[bit % 2]! >> (19 - (bit >> 1))) & 1)
    }
    code += alphabet[digit]
  }
  return code
}

export function plotPoint(code: string) {
  if (typeof code !== 'string' || code.length !== 8) throw Error('PLOT_CODE')
  let x = 0,
    z = 0,
    horizontal = true
  for (const char of code) {
    const digit = alphabet.indexOf(char)
    if (digit < 0) throw Error('PLOT_CODE')
    for (let n = 4; n >= 0; n--) {
      const bit = (digit >> n) & 1
      if (horizontal) x = 2 * x + bit
      else z = 2 * z + bit
      horizontal = !horizontal
    }
  }
  return { x: x - coordinateOffset, z: z - coordinateOffset }
}

export function plotLocation(x: number, z: number) {
  checkPoint(x, z)
  const chunk = { x: Math.floor(x / 64), z: Math.floor(z / 64) }
  const region = { x: Math.floor(x / 1024), z: Math.floor(z / 1024) }
  const offset = (z - chunk.z * 64) * 64 + (x - chunk.x * 64)
  return { region, chunk, offset }
}

export interface PlotWorld {
  genesis: string
  root: string
}

export interface PlotAddress extends PlotWorld {
  version: 1
  code: string
}

function checkWorld({ genesis, root }: PlotWorld) {
  for (const hash of [genesis, root])
    if (typeof hash !== 'string' || !/^0x[0-9a-f]{64}$/.test(hash)) throw Error('PLOT_WORLD')
}

export function plotAddress(world: PlotWorld, x: number, z: number): PlotAddress {
  checkWorld(world)
  return { version: 1, genesis: world.genesis, root: world.root, code: plotCode(x, z) }
}

export function resolvePlotAddress(world: PlotWorld, address: PlotAddress) {
  checkWorld(world)
  if (address.version !== 1 || address.genesis !== world.genesis || address.root !== world.root)
    throw Error('PLOT_WORLD')
  return plotPoint(address.code)
}
