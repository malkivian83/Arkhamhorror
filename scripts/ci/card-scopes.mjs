import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

// Opt in only boundaries with explicit dynamic consumers. A new module stays broad.
const modules = {
  'memory-fortune': [
    'apps/web/src/game/memory-fortune.test.ts',
    'scripts/cards-import/memory-fortune.test.mjs',
    'packages/cards/src/sefina-rousseau/',
    'packages/engine/src/discard-lock.test.ts',
  ],
  'last-resort': [
    'apps/web/src/game/last-resort',
    'scripts/cards-import/last-resort.test.mjs',
    'packages/cards/src/ashcan-pete/integration.test.ts',
    'packages/cards/src/sefina-rousseau/',
    'packages/cards/src/damage-reactions/',
    'packages/cards/src/protection-tools/',
    'packages/cards/src/asset-rescue/',
    'packages/cards/src/tommy-original/',
    'packages/cards/src/finn-calvin/',
  ],
  'butterfly-effect': [
    'apps/web/src/game/butterfly-effect',
    'scripts/cards-import/butterfly-effect.test.mjs',
    'packages/cards/src/silas-winifred/',
    'packages/cards/src/amanda-sharpe/',
    'packages/cards/src/conditional-commit/',
    'packages/cards/src/advanced-tests/',
  ],
  'field-research': [
    'apps/web/src/game/field-research',
    'scripts/cards-import/field-research.test.mjs',
  ],
  'asset-rescue': ['apps/web/src/game/asset-rescue', 'scripts/cards-import/asset-rescue.test.mjs'],
  'tommy-original': [
    'apps/web/src/game/tommy-original',
    'scripts/cards-import/tommy-original.test.mjs',
  ],
  'amanda-sharpe': [
    'apps/web/src/game/amanda-sharpe',
    'scripts/cards-import/amanda-sharpe.test.mjs',
  ],
  'daniela-monterey': [
    'apps/web/src/game/daniela-monterey',
    'scripts/cards-import/daniela-monterey.test.mjs',
  ],
  'silas-winifred': [
    'apps/web/src/game/silas-winifred',
    'scripts/cards-import/silas-winifred.test.mjs',
  ],
  'hemlock-vale': ['apps/web/src/game/hemlock-vale-'],
  'edge-of-the-earth': ['apps/web/src/game/edge-of-the-earth-'],
  'finn-calvin': ['apps/web/src/game/finn-calvin', 'scripts/cards-import/finn-calvin.test.mjs'],
  'basic-weaknesses': [
    'apps/web/src/game/basic-weaknesses',
    'scripts/cards-import/basic-weaknesses.test.mjs',
  ],
  'amina-charlie-george-patrice': [
    'apps/web/src/game/amina-charlie-george-patrice',
    'scripts/cards-import/amina-charlie-george-patrice.test.mjs',
  ],
  'wilson-marion-kohaku-kymani': [
    'apps/web/src/game/wilson-marion-kohaku-kymani',
    'scripts/cards-import/wilson-marion-kohaku-kymani.test.mjs',
  ],
  'tony-alessandra-bob-carson': [
    'apps/web/src/game/tony-alessandra-bob-carson',
    'scripts/cards-import/tony-alessandra-bob-carson.test.mjs',
  ],
  'mary-lucius-mcglen-darrell': [
    'apps/web/src/game/mary-lucius-mcglen-darrell',
    'scripts/cards-import/mary-lucius-mcglen-darrell.test.mjs',
  ],
  'trish-dexter': ['apps/web/src/game/trish-dexter', 'scripts/cards-import/trish-dexter.test.mjs'],
  'william-yorick': [
    'apps/web/src/game/william-yorick.test.ts',
    'apps/web/src/game/yorick-rita-session.test.ts',
  ],
  'rita-young': [
    'apps/web/src/game/rita-young.test.ts',
    'apps/web/src/game/yorick-rita-session.test.ts',
  ],
}
const boundaries = new Set([
  'packages/cards/src/index.ts',
  'packages/cards/src/campaign.ts',
  'packages/cards/src/core-2026/player-cards.ts',
])
const consumers = [
  'packages/saves',
  'apps/server/src/online/table.test.ts',
  'apps/server/src/online/lobbies.test.ts',
  'apps/web/src/game/session.test.ts',
  'apps/web/src/game/fallbackCards.test.ts',
  'apps/web/src/game/cardText.test.ts',
]
let imports
export function importedPaths(file, source) {
  return [...source.matchAll(/(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"]([^'"]+)['"]/g)]
    .map((m) => m[1])
    .flatMap((spec) =>
      spec.startsWith('@lcg/cards/')
        ? ['packages/cards/src/' + spec.slice('@lcg/cards/'.length)]
        : spec.startsWith('.')
          ? [relative('.', resolve(dirname(file), spec)).replaceAll('\\', '/')]
          : [],
    )
}
function repositoryImports() {
  if (imports) return imports
  const result = []
  function walk(dir) {
    if (!existsSync(dir)) return
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'dist', 'catalog', 'data'].includes(item.name)) continue
      const file = `${dir}/${item.name}`
      if (item.isDirectory()) walk(file)
      else if (/\.(?:ts|vue|mjs)$/.test(file)) {
        const source = readFileSync(file, 'utf8')
        const targets = importedPaths(file, source)
        result.push({ file, targets })
      }
    }
  }
  for (const dir of ['packages', 'apps/web/src', 'apps/server/src', 'scripts/cards-import'])
    walk(dir)
  imports = result
  return imports
}

/** Return undefined if a module is unknown or a helper escapes its reviewed boundary. */
export function isolatedCardTests(module, connections) {
  if (!Object.hasOwn(modules, module)) return undefined
  const prefix = `packages/cards/src/${module}`
  try {
    const external = (connections ?? repositoryImports()).filter(
      ({ file, targets }) =>
        !file.startsWith(prefix + '/') &&
        targets.some((t) => t === prefix || t.startsWith(prefix + '/')),
    )
    if (external.some(({ file }) => !file.includes('.test.') && !boundaries.has(file)))
      return undefined
    // Root-level contract/campaign tests load the registry dynamically; never infer them from imports.
    const contracts = readdirSync('packages/cards/src')
      .filter((n) => /\.test\.(?:ts|mjs)$/.test(n))
      .map((n) => `packages/cards/src/${n}`)
    return [
      prefix + '/',
      ...modules[module],
      ...contracts,
      ...consumers,
      ...external.filter(({ file }) => file.includes('.test.')).map(({ file }) => file),
    ]
  } catch {
    return undefined
  }
}
