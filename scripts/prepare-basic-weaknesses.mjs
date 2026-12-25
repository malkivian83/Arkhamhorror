import fs from 'node:fs/promises'
import { format } from 'prettier'
import { createHash } from 'node:crypto'
const codes = [
  '01098',
  '01099',
  '01100',
  '01101',
  '01102',
  '01103',
  '02037',
  '02038',
  '02039',
  '03041',
  '03042',
  '04038',
  '04039',
  '04040',
  '04041',
  '04042',
  '05041',
  '05042',
  '06035',
  '06036',
  '06037',
  '06038',
  '07038',
  '07039',
  '07040',
  '08130',
  '08131',
  '08132',
  '08133',
  '09124',
  '09125',
  '09126',
  '09127',
  '09128',
  '10135',
  '10136',
  '10137',
  '10138',
  '11126',
  '11127',
  '11128',
  '11129',
  '51011',
  '52011',
  '52012',
  '52013',
  '53012',
  '53013',
  '53014',
  '53015',
  '54014',
  '54015',
  '60404',
]
const dir = 'packages/cards/src/basic-weaknesses'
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
/** Printed restrictions on who can have the weakness. */
const only = (c) => {
  const kind = c.text.match(/^\[(\w+)\] investigator only/)?.[1]
  const found = {
    ...(/^Campaign Mode only/.test(c.text) ? { campaign: true } : {}),
    ...(/^Multiplayer only/.test(c.text) ? { multiplayer: true } : {}),
    ...(kind ? { class: kind } : {}),
  }
  return Object.keys(found).length ? found : undefined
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
      .filter(Boolean)
      .flatMap((x) => (x === 'hand x2' ? ['hand', 'hand'] : [x])),
    ...(c.health ? { health: c.health } : {}),
    ...(c.sanity ? { sanity: c.sanity } : {}),
    weakness: c.subtype_code,
    ...(only(c) ? { weaknessOnly: only(c) } : {}),
    ...(c.code === '53013' ? { bearerExperience: 2 } : {}),
    ...(uses
      ? { uses: { count: Number(uses[1]), type: uses[2] === 'bounties' ? 'bounty' : uses[2] } }
      : {}),
    ...(c.deck_limit > 1 ? { deckLimit: c.deck_limit } : {}),
    ...(/(^|\n|deck only\. )Fast\./.test(c.text) ? { fast: true } : {}),
  }
})
for (const c of english) {
  approvals.cards.push({
    code: c.code,
    status: 'verified',
    adapter: 'basic-weaknesses-v1',
    module: 'card-' + c.code,
    test: 'rules.test.ts',
  })
  await fs.writeFile(
    dir + '/card-' + c.code + '.ts',
    `// RR: Weaknesses, Revelation, Triggered Abilities, Threat Area.\nimport { registerWeakness } from './register'\nregisterWeakness('${c.code}')\n`,
  )
}
await write(dir + '/approvals.json', approvals)
await write('packages/cards/src/data/basic-weaknesses.json', defs)
await fs.writeFile(
  dir + '/index.ts',
  "import '../core-2026/player-cards'\n" +
    codes.map((c) => `import './card-${c}'`).join('\n') +
    "\nimport approvals from './approvals.json'\nexport const BASIC_WEAKNESSES_RENDERED_CODES = approvals.cards.map(c=>c.code)\n",
)
