// RR: Massive, Engagement, Direct Damage, Printed Values, Search, Doom, Attacks of Opportunity.
import {
  attackDamage,
  availableAbilities,
  dispatch,
  playerCardBehavior,
  playerCardDef,
  shroudOf,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, during, ghoul, labels, spawnAt } from '@lcg/engine/testing'
import { expect, it } from 'vitest'
import { game, hand, me, patch, withAsset } from './testing'

const name = (code: string) => playerCardDef(code)!.name
const run = (s: GameState, ...messages: Message[]) =>
  dispatch({ ...s, pending: null, queue: [] }, ...messages, {
    type: 'PlayerWindow',
    investigator: 'a',
  })
const massive = { ...ghoul, name: 'Huge', health: 9, keywords: ['massive' as const] }
const named = (s: GameState, n: string) => Object.values(s.enemies).find((e) => e.name === n)!

it('Oops! counts a ready Massive enemy at your location as engaged with you', () => {
  let s = during(
    hand(game(), '02113'),
    patch({ skills: { willpower: 3, intellect: 3, combat: 1, agility: 3 } }),
    spawnAt('A', massive, null),
    spawnAt('A', { ...ghoul, name: 'Other', health: 8 }, 'a'),
  )
  s = choose(s, 'action.fight', { enemy: 'Huge' })
  s = choose(s, 'choice.revealToken')
  s = choose(s, 'ability.playCard', { card: name('02113') })
  expect(named(s, 'Other').damageTaken).toBe(1)
})

it.each([
  [false, 1],
  [true, 2],
])("Finn's Trusty .38 against a Massive enemy (exhausted: %s) deals %i", (exhausted, damage) => {
  let s = during(withAsset(game(), '04011', { uses: 3 }), (x) => x, spawnAt('A', massive, null))
  const e = named(s, 'Huge')
  s = { ...s, enemies: { ...s.enemies, [e.id]: { ...e, exhausted } } }
  const fight = availableAbilities(s, 'a').find((o) => o.key.endsWith(':fight'))!
  s = dispatch({ ...s, interactive: true, pending: null, queue: [] }, ...fight.then)
  expect(attackDamage(s, s.skillTest!)).toBe(damage)
})

it.each([
  ['12062', 'cultist', 'horror'],
  ['12059', 'skull', 'damage'],
  ['12071', 'skull', 'damage'],
] as const)(
  '%s without charges: its %s penalty can be assigned to an ally',
  (code, token, kind) => {
    const s = withAsset(game(), code, { uses: 0 })
    const messages = playerCardBehavior(code)!.onTokenRevealed!(s, token, s.assets[code]!)
    const taken = messages.find((m) => m.type === 'TakeDamage')!
    expect(taken).toMatchObject({ [kind]: 1 })
    expect(taken).not.toHaveProperty('direct')
  },
)

it('Bandages heals an Ally without an ally slot, but not other assets', () => {
  const s = withAsset(withAsset(game(), '12073', { uses: 3 }), '02014', { damage: 1 })
  const react = (asset: string) =>
    playerCardBehavior('12073')!.reactions!(
      s,
      { type: 'afterAssetDamaged', asset, damage: 1, horror: 0 },
      s.assets['12073']!,
    )
  expect(react('02014')).toHaveLength(1)
  expect(react('12073')).toEqual([])
})

it('Bounty multiplies printed "per investigator" health', () => {
  const s = during(game(['a', 'b']), (x) => x, spawnAt('A', { ...ghoul, health: 2 }, 'a'))
  const enemy = Object.values(s.enemies)[0]!
  const amount = (perInvestigator: boolean) =>
    JSON.stringify(
      playerCardBehavior('60161')!.handReactions!(
        s,
        { type: 'enemyDefeated', enemy: { ...enemy, healthPerInvestigator: perInvestigator } },
        'a',
      )[0]!.then,
    )
  expect(amount(false)).toContain('"remaining":2')
  expect(amount(true)).toContain('"remaining":4')
})

it('Prophesy counts doom on locations', () => {
  const s = game()
  const icons = (state: GameState) =>
    playerCardBehavior('05034')!.additionalIcons!(state, {} as never, 'a')
  const doomed = { ...s, locations: { ...s.locations, A: { ...s.locations.A!, doom: 3 } } }
  expect(icons({ ...s, doom: 0 })).toEqual({ wild: 0 })
  expect(icons({ ...doomed, doom: 0 })).toEqual({ wild: 1 })
})

it('investigating with Buried Secrets provokes attacks of opportunity', () => {
  const s = run(game(), { type: 'ResolveWeakness', investigator: 'a', code: '08009' })
  const ability = availableAbilities(s, 'a').find((o) => o.label === 'ability.buriedInvestigate')!
  expect(ability.provokes).toBe(true)
  expect(ability.then[0]).toMatchObject({ difficulty: shroudOf(s, me(s).location!) })
})

it("Delilah O'Rourke pays the current evade value", () => {
  let s = during(
    withAsset(game(), '06281'),
    patch({ resources: 10, hand: ['03108'] }),
    spawnAt('A', { ...ghoul, evade: 3, health: 5 }, 'a'),
  )
  // Anatomical Diagrams: -2 fight and evade until the end of the turn.
  s = choose(s, 'action.playFast', { card: name('03108') })
  const before = me(s).resources
  const offered = playerCardBehavior('06281')!.fastOptions!(s, s.assets['06281']!)
  expect(offered[0]!.params).toMatchObject({ n: 1 })
  s = run(s, ...offered[0]!.then)
  expect(me(s).resources).toBe(before - 1)
})

it('Cover Up is not offered when discovering clues at another location', () => {
  let s = run(game(), { type: 'ResolveWeakness', investigator: 'a', code: '01007' })
  s = { ...s, locations: { ...s.locations, B: { ...s.locations.B!, clues: 2, revealed: true } } }
  s = run(s, { type: 'DiscoverClues', investigator: 'a', location: 'B', amount: 1 })
  expect(labels(s)).not.toContain('ability.originalCoverUp')
  expect(me(s).clues).toBe(1)
})

it('Grievous Wound is offered after attacking with a Knife discarded as a cost', () => {
  let s = during(
    withAsset(game(), '01086'),
    patch({ resources: 5, hand: ['09027'] }),
    spawnAt('A', { ...ghoul, fight: 1, health: 8 }, 'a'),
  )
  s = choose(s, 'ability.classicKnifeDiscard', { card: name('01086'), enemy: 'Ghoul' })
  expect(s.assets['01086']).toBeUndefined()
  s = choose({ ...s, chaosBag: [0] }, 'choice.revealToken')
  if (labels(s).includes('choice.applyResults')) s = choose(s, 'choice.applyResults')
  s = choose(s, 'ability.playCard', { card: name('09027') })
  expect(Object.values(s.treacheries).map((t) => t.code)).toEqual(['09027'])
})
