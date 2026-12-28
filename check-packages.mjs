import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const consumer = mkdtempSync(join(tmpdir(), 'myaiworld-consumer-'))
try {
  const output = execFileSync(
    'npm',
    ['pack', '--workspaces', '--ignore-scripts', '--json', '--pack-destination', consumer],
    { encoding: 'utf8' },
  )
  const archives = JSON.parse(output)
  assert.deepEqual(archives.map((item) => item.name).sort(), [
    '@myaiworld/game-core',
    '@myaiworld/protocol',
  ])
  for (const { name, files } of archives) {
    const folder = name.split('/')[1]
    const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
    assert.ok(!manifest.private)
    assert.equal(manifest.publishConfig.access, 'public')
    assert.equal(readFileSync(join(folder, 'LICENSE'), 'utf8'), readFileSync('LICENSE', 'utf8'))
    const paths = files.map(({ path }) => path)
    for (const entry of [
      'LICENSE',
      'README.md',
      'package.json',
      'dist/index.js',
      'dist/index.d.ts',
    ])
      assert.ok(paths.includes(entry), name + ' missing ' + entry)
    for (const path of paths)
      assert.match(path, /^(LICENSE|README\.md|package\.json|dist\/[\w/-]+\.(js|d\.ts))$/)
  }

  writeFileSync(join(consumer, 'package.json'), '{"private":true,"type":"module"}\n')
  const options = { cwd: consumer, stdio: 'inherit' }
  execFileSync(
    'npm',
    [
      'install',
      '--offline',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      ...archives.map(({ filename }) => './' + filename),
    ],
    options,
  )
  const source = [
    "import { worldId, worldPoint, plotPoint, plotCode } from '@myaiworld/protocol'",
    "import { frontierOf } from '@myaiworld/game-core'",
    "if (plotPoint(plotCode(-129, 0)).x !== -129) throw Error('Invalid address')",
    'const cells = frontierOf([worldPoint(worldId(0, 0))])',
    "if (cells.length !== 4) throw Error('Invalid frontier')",
  ].join('\n')
  writeFileSync(join(consumer, 'example.mts'), source)
  execFileSync(process.execPath, ['example.mts'], options)
  execFileSync(
    process.execPath,
    [
      fileURLToPath(import.meta.resolve('typescript/bin/tsc')),
      '--module',
      'NodeNext',
      '--target',
      'ES2023',
      '--strict',
      '--noEmit',
      'example.mts',
    ],
    options,
  )
  console.log('Verified both packed ESM and declaration entry points')
} finally {
  rmSync(consumer, { recursive: true, force: true })
}
