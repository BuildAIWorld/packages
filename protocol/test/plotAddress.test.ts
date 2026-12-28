import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  plotCode,
  plotPoint,
  plotLocation,
  plotAddress,
  resolvePlotAddress,
  worldId,
  worldPoint,
} from '../src/index.js'

test('Morton vectors preserve axis order, leading zeros and distinct polar cells', () => {
  for (const [x, z, code] of [
    [-524288, -524288, '00000000'],
    [524287, 524287, 'zzzzzzzz'],
    [524287, -524288, 'pbpbpbpb'],
    [-524288, 524287, 'bpbpbpbp'],
    [-1, -1, '7zzzzzzz'],
    [0, 0, 's0000000'],
    [1, 0, 's0000002'],
    [0, 1, 's0000001'],
    [127, 0, 's0000bpb'],
    [128, 0, 's0001000'],
    [-129, -1, '7zzzyzzz'],
    [0, 102400, 's50h0000'],
    [0, 102401, 's50h0001'],
  ] as const) {
    assert.equal(plotCode(x, z), code)
    assert.deepEqual(plotPoint(code), { x, z })
    assert.deepEqual(worldPoint(worldId(x, z)), { x, z })
  }
})

test('central addresses are unique and grid 2 spans exactly 40 bits', () => {
  const codes = new Set<string>()
  assert.equal(worldId(-524288, -524288), 0)
  assert.equal(worldId(524287, 524287), 2 ** 40 - 1)
  for (const bad of [-1, 2 ** 40, 0.1, NaN, Infinity]) assert.throws(() => worldPoint(bad))
  for (let i = 0; i < 65536; i++) {
    const x = (i % 256) - 128,
      z = Math.floor(i / 256) - 128
    const key = (z + 524288) * 1048576 + x + 524288
    assert.deepEqual(worldPoint(key), { x, z })
    const code = plotCode(x, z)
    codes.add(code)
    const p = plotPoint(code)
    assert.equal(worldId(p.x, p.z), key)
  }
  assert.equal(codes.size, 65536)
})

test('region and chunk prefixes match Euclidean grid partitions', () => {
  const edges = [
    -524288, -1025, -1024, -129, -128, -65, -64, -1, 0, 63, 64, 127, 128, 1023, 1024, 524287,
  ]
  const alphabet = '0123456789bcdefghjkmnpqrstuvwxyz'
  for (const x of edges)
    for (const z of edges) {
      const { region, chunk, offset } = plotLocation(x, z)
      const bits = (a: number, b: number) =>
        [...plotCode(a, b)].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('')
      const code = bits(x, z)
      assert.equal(code.slice(0, 20), bits(region.x * 1024, region.z * 1024).slice(0, 20))
      assert.equal(code.slice(0, 28), bits(chunk.x * 64, chunk.z * 64).slice(0, 28))
      assert.ok(offset >= 0 && offset < 4096)
      assert.equal(chunk.x * 64 + (offset % 64), x)
      assert.equal(chunk.z * 64 + Math.floor(offset / 64), z)
    }
})

test('reject malformed strings, unsafe coordinates, foreign worlds and versions', () => {
  for (const code of [
    '',
    '0000000',
    '000000000',
    '0000000A',
    's000000 ',
    '0000000i',
    'a0000000',
    '1.0:s0000000',
    's000000\n',
    '000000😃',
  ])
    assert.throws(() => plotPoint(code), /PLOT_CODE/)
  for (const n of [-524289, 524288, NaN, Infinity, 1.25, Number.MAX_SAFE_INTEGER])
    for (const fn of [plotCode, plotLocation, worldId]) {
      assert.throws(() => fn(n, 0), /COORDINATE/)
      assert.throws(() => fn(0, n), /COORDINATE/)
    }
  const world = { genesis: '0x' + '01'.repeat(32), root: '0x' + 'ab'.repeat(32) }
  const address = plotAddress(world, -1, 42)
  assert.deepEqual(resolvePlotAddress(world, address), { x: -1, z: 42 })
  for (const change of [{ root: world.genesis }, { genesis: world.root }, { version: 2 as 1 }])
    assert.throws(() => resolvePlotAddress(world, { ...address, ...change }), /PLOT_WORLD/)
  assert.throws(() => plotAddress({ ...world, root: '0xab' }, 0, 0), /PLOT_WORLD/)
  assert.throws(() => resolvePlotAddress(world, { ...address, code: 'S0000000' }), /PLOT_CODE/)
})
