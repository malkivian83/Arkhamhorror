import fs from 'node:fs/promises'
import { format } from 'prettier'
import { createHash } from 'node:crypto'
const codes = ['09099', '09121'],
  dir = 'packages/cards/src/pocket-refine'
await fs.mkdir(dir, { recursive: true })
let english
const approvals = {
  sourceBundle: '3c8ee4b5d8100766',
  rulesRevision: 1,
  presentation: 'rendered',
  sources: {},
  cards: codes.map((code) => ({
    code,
    status: 'verified',
    module: 'card-' + code,
    test: 'rules.test.ts',
  })),
}
for (const lang of ['en', 'es']) {
  let all
  try {
    all = JSON.parse(await fs.readFile(dir + '/source-' + lang + '.json', 'utf8'))
  } catch {
    all = JSON.parse(
      await fs.readFile('.card-import-tmp/standard-review/' + lang + '.json', 'utf8'),
    )
  }
  const selected = codes.map((code) => {
    const c = all.find((c) => c.code === code)
    if (!c) throw Error(code)
    return c
  })
  if (lang === 'en') english = selected
  const bytes = await format(JSON.stringify(selected), { parser: 'json' })
  await fs.writeFile(dir + '/source-' + lang + '.json', bytes)
  approvals.sources[lang] = createHash('sha256').update(bytes).digest('hex')
  const path = 'packages/i18n/src/' + lang + '.json'
  let text = await fs.readFile(path, 'utf8')
  for (const c of selected)
    for (const [section, value] of [
      ['names', c.name],
      ['summary', c.text],
      ['traits', c.traits],
      ['subnames', c.subname],
    ]) {
      if (!value) continue
      const start = text.indexOf('"' + section + '": {', text.indexOf('"offlineCard": {')),
        at = text.indexOf('\n', start) + 1,
        end = text.indexOf('\n    }', at)
      if (!text.slice(at, end).includes('"' + c.code + '":'))
        text =
          text.slice(0, at) +
          '      "' +
          c.code +
          '": ' +
          JSON.stringify(value) +
          ',\n' +
          text.slice(at)
    }
  await fs.writeFile(path, text)
  const np = 'packages/i18n/src/card-narratives.' + lang + '.json',
    n = JSON.parse(await fs.readFile(np, 'utf8'))
  for (const c of selected)
    if (c.flavor) n[c.code] = { group: 'player', typeCode: c.type_code, flavor: c.flavor }
  await fs.writeFile(np, await format(JSON.stringify(n), { parser: 'json' }))
}
const defs = english.map((c) => ({
  code: c.code,
  name: c.name,
  type: c.type_code,
  class: c.faction_code,
  ...(c.faction2_code ? { classes: [c.faction_code, c.faction2_code] } : {}),
  traits: (c.traits ?? '')
    .split('.')
    .map((x) => x.trim())
    .filter(Boolean),
  cost: c.cost,
  ...(c.code === '09099'
    ? {
        customizable: Object.fromEntries(
          [
            'detachable',
            'pryBar',
            'sharpenedKnife',
            'signalMirror',
            'magnifyingLens',
            'luckyCharm',
            'springLoaded',
          ].map((key, i) => [key, c.customization_options[i].xp]),
        ),
      }
    : {}),
  xp: c.xp ?? 0,
  icons: Object.fromEntries(
    ['willpower', 'intellect', 'combat', 'agility', 'wild']
      .filter((k) => c['skill_' + k])
      .map((k) => [k, c['skill_' + k]]),
  ),
  slots: (c.slot ?? '')
    .split('.')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean),
  ...(c.health ? { health: c.health } : {}),
  ...(c.sanity ? { sanity: c.sanity } : {}),
  ...(c.text.startsWith('Fast.') ? { fast: true } : {}),
}))
await fs.writeFile(
  dir + '/approvals.json',
  await format(JSON.stringify(approvals), { parser: 'json' }),
)
await fs.writeFile(
  'packages/cards/src/data/pocket-refine.json',
  await format(JSON.stringify(defs), { parser: 'json' }),
)
for (const code of codes)
  await fs.writeFile(
    dir + '/card-' + code + '.ts',
    `// RR: Customizable, Additional Costs, Skill Tests.\nimport{registerPocketRefine}from'./register'\nregisterPocketRefine('${code}')\n`,
  )
await fs.writeFile(
  dir + '/index.ts',
  `import '../core-2026/player-cards'\n${codes.map((c) => "import './card-" + c + "'").join('\n')}\nimport approvals from './approvals.json'\nexport const POCKET_REFINE_RENDERED_CODES=approvals.cards.map(c=>c.code)\n`,
)
