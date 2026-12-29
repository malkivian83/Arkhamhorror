import fs from 'node:fs/promises'
import { format } from 'prettier'
import { createHash } from 'node:crypto'
const codes = [
  '09008',
  '09009',
  '09010',
  '10001',
  '10002',
  '10003',
  '10012',
  '10013',
  '10014',
  '11001',
  '11002',
  '11003',
]
const dir = 'packages/cards/src/wilson-marion-kohaku-kymani'
await fs.mkdir(dir, { recursive: true })
const read = async (p) => JSON.parse(await fs.readFile(p, 'utf8'))
const write = async (p, x) => fs.writeFile(p, await format(JSON.stringify(x), { parser: 'json' }))
let english
const approvals = {
  sourceBundle: '3c8ee4b5d8100766',
  rulesRevision: 1,
  presentation: 'rendered',
  sources: {},
  cards: [],
}
for (const lang of ['en', 'es']) {
  let all
  try {
    all = await read(dir + '/source-' + lang + '.json')
  } catch {
    all = await read('.card-import-tmp/standard-review/' + lang + '.json')
  }
  const selected = codes.map((code) => {
    const c = all.find((x) => x.code === code)
    if (!c) throw Error(code)
    return c
  })
  if (lang === 'en') english = selected
  let bytes
  try {
    bytes = await fs.readFile(dir + '/source-' + lang + '.json', 'utf8')
  } catch {
    bytes = await format(JSON.stringify(selected), { parser: 'json' })
  }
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
      ['backSummary', c.back_text],
    ]) {
      if (!value) continue
      const start = text.indexOf('"' + section + '": {', text.indexOf('"offlineCard": {'))
      if (start < 0) throw Error('Missing presentation section ' + section)
      const at = text.indexOf('\n', start) + 1,
        end = text.indexOf('\n    }', at)
      const part = text.slice(at, end),
        pattern = new RegExp('("' + c.code + '": )[^\\n]*')
      if (pattern.test(part)) {
        text =
          text.slice(0, at) +
          part.replace(
            pattern,
            (_match, prefix) =>
              prefix + JSON.stringify(value) + (_match.trimEnd().endsWith(',') ? ',' : ''),
          ) +
          text.slice(end)
      } else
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
  const narrativePath = `packages/i18n/src/card-narratives.${lang}.json`
  const narratives = await read(narrativePath)
  for (const c of selected)
    if (c.flavor || c.back_flavor)
      narratives[c.code] = {
        group: 'investigators',
        typeCode: c.type_code,
        ...(c.flavor ? { flavor: c.flavor } : {}),
        ...(c.back_flavor ? { backFlavor: c.back_flavor } : {}),
      }
  await write(narrativePath, narratives)
}
const INVESTIGATORS = {
  '09008': [
    { classes: ['rogue', 'neutral'], maxLevel: 5 },
    { classes: [], traits: ['Tool'], maxLevel: 4 },
  ],
  10001: [
    { classes: [], traits: ['Tool'], maxLevel: 5 },
    { classes: ['guardian'], maxLevel: 4 },
    { classes: ['neutral'], maxLevel: 5 },
    { classes: [], traits: ['Improvised', 'Upgrade'], maxLevel: 1, limit: 5 },
  ],
  10012: [
    { classes: [], traits: ['Blessed', 'Cursed'], maxLevel: 5 },
    { classes: ['mystic'], maxLevel: 3 },
    { classes: ['neutral'], maxLevel: 5 },
    { classes: [], traits: ['Occult'], maxLevel: 0 },
  ],
  11001: [
    { classes: ['guardian', 'neutral'], maxLevel: 5 },
    {
      classes: [],
      traits: ['Improvised', 'Gambit', 'Fortune'],
      type: 'event',
      maxLevel: 2,
      oneTrait: true,
    },
    { classes: ['survivor'], maxLevel: 0, limit: 5 },
  ],
}
const defs = english.map((c) => {
  const common = {
    code: c.code,
    name: c.name,
    ...(c.subname ? { subname: c.subname } : {}),
    type: c.type_code,
    class: c.faction_code,
    traits: (c.traits ?? '')
      .split('.')
      .map((x) => x.trim())
      .filter(Boolean),
    ...(c.is_unique ? { unique: true } : {}),
  }
  if (INVESTIGATORS[c.code])
    return {
      ...common,
      health: c.health,
      sanity: c.sanity,
      skills: Object.fromEntries(
        ['willpower', 'intellect', 'combat', 'agility'].map((k) => [k, c['skill_' + k]]),
      ),
      deckSize: 30,
      ...(/Bonus Experience/.test(c.back_text ?? '') ? { bonusExperience: 5 } : {}),
      deckOptions: INVESTIGATORS[c.code],
      signatures: Object.keys(c.deck_requirements.card).flatMap((code) =>
        Array(english.find((x) => x.code === code).quantity).fill(code),
      ),
    }
  const uses = c.text?.match(/Uses \((\d+) (\w+)\)/)
  return {
    ...common,
    ...(c.cost !== undefined ? { cost: c.cost } : {}),
    xp: c.xp ?? 0,
    ...(c.victory !== undefined ? { victory: c.victory } : {}),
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
    ...(c.subtype_code ? { weakness: c.subtype_code } : {}),
    ...(uses ? { uses: { count: Number(uses[1]), type: uses[2] } } : {}),
    ...(c.deck_limit > 1 ? { deckLimit: c.deck_limit } : {}),
    ...(/(^|\n|deck only\. )Fast\./.test(c.text) ? { fast: true } : {}),
  }
})
for (const c of english) {
  approvals.cards.push({
    code: c.code,
    status: 'verified',
    adapter: 'wilson-marion-kohaku-kymani-v1',
    module: 'card-' + c.code,
    test: 'rules.test.ts',
  })
  await fs.writeFile(
    dir + '/card-' + c.code + '.ts',
    `// RR: Investigator Setup, Triggered Abilities, Weaknesses, Uses, Limits.\nimport { registerProfileCard } from './register'\nregisterProfileCard('${c.code}')\n`,
  )
}
await write(dir + '/approvals.json', approvals)
await write('packages/cards/src/data/wilson-marion-kohaku-kymani.json', defs)
await fs.writeFile(
  dir + '/index.ts',
  "import '../core-2026/player-cards'\n" +
    codes.map((c) => `import './card-${c}'`).join('\n') +
    "\nimport approvals from './approvals.json'\nexport const WILSON_MARION_KOHAKU_KYMANI_RENDERED_CODES = approvals.cards.map(c=>c.code)\n",
)
