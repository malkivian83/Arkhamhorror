import { expect, it } from 'vitest'
import {
  dispatch,
  upgradeSlotAssignments,
  playerCardBehavior,
  registerPlayerCards,
  type Message,
  type GameState,
  type Treachery,
} from '@lcg/engine'
import { choose, spawnAt, ghoul } from '@lcg/engine/testing'
import { game, me, patch, play, withAsset } from '../dunwich-pilot/testing'
const run = (s: GameState, ...messages: Message[]) =>
  dispatch({ ...s, pending: null, queue: [] }, ...messages)
const put = (s: GameState, code: string) =>
  run(s, { type: 'PutAssetIntoPlay', investigator: 'a', code })
const oaths = ['11121', '11122', '11123']
it.each([
  ['11121', 'Pact', 'Terror'],
  ['11122', 'Curse', 'Hex'],
  ['11123', 'Omen', 'Power'],
] as const)(
  '%s cancels either relevant trait for its drawer, paying with a different oath',
  (code, first, second) => {
    const other = oaths.find((c) => c !== code)!
    const s = withAsset(withAsset(game(), code), other)
    const options = (trait: string, investigator = 'a', owner?: string) => {
      const card: Treachery = {
        id: 't',
        kind: 'treachery',
        code: 'test-curse',
        name: 'test',
        keywords: [],
        traits: [trait],
        placement: { type: 'limbo' },
        ...(owner ? { owner } : {}),
      }
      const state = { ...s, treacheries: { t: card } }
      return {
        state,
        choices: playerCardBehavior(code)!.reactions!(
          state,
          { type: 'whenTreacheryDrawn', treachery: 't', investigator },
          s.assets[code]!,
        ),
      }
    }
    expect(options('Hazard').choices).toHaveLength(0)
    expect(options(first, 'b').choices).toHaveLength(0)
    expect(options(first, 'a', 'a').choices).toHaveLength(0)
    for (const trait of [first, second]) {
      const { state, choices } = options(trait)
      expect(choices).toHaveLength(2)
      const paid = run(
        state,
        ...choices.find((c) => c.target?.type === 'asset' && c.target.id === other)!.then,
      )
      expect(paid.treacheries.t?.canceled).toBe(true)
      expect(options(trait).state.treacheries.t.canceled).toBeUndefined()
      const result = run(paid, { type: 'AfterRevelation', investigator: 'a', treachery: 't' })
      // Paying with the other copy never exhausts the source.
      expect(result.assets[code]?.exhausted).toBe(false)
      expect(result.assets[other]).toBeUndefined()
      expect(me(result).discard).toContain(other)
      expect(result.encounterDiscard.at(-1)?.code).toBe('test-curse')
      expect(result.treacheries.t).toBeUndefined()
    }
  },
)
it('shares a single arcane slot and enforces the group maximum across investigators', () => {
  const s = withAsset(withAsset(withAsset(game(['a', 'b']), '01060'), oaths[0]!), oaths[1]!)
  const full = put(s, oaths[2]!)
  expect(Object.values(full.assets)).toHaveLength(4)
  expect(playerCardBehavior('11121')!.canPlay!(full, 'b')).toBe(false)
  expect(Object.values(put(full, '11121').assets)).toHaveLength(4)
  expect(put(full, '01060').pending?.question.prompt).toBe('prompt.freeSlot')
})
it('only attaches a pocket to your own clothing or armor on your turn', () => {
  const can = playerCardBehavior('09065')!.canPlay!
  expect(can(withAsset(game(), '01087'), 'a')).toBe(false)
  expect(can(withAsset(game(), '01094', { owner: 'b' }), 'a')).toBe(false)
  const s = withAsset(game(), '01094')
  expect(can({ ...s, activeTurn: 'b' }, 'a')).toBe(false)
  expect(can(s, 'a')).toBe(true)
})
it('offers one shared Illicit slot and checks it on losing the upgrade or host', () => {
  registerPlayerCards([
    {
      code: 'pocket-test',
      name: 'Pocket test',
      type: 'asset',
      class: 'rogue',
      traits: ['Illicit'],
      slots: ['accessory'],
      cost: 0,
    },
  ])
  const host = withAsset(game(), '01094')
  const s = run(patch({ hand: ['09065'] })(host), {
    type: 'PlayCard',
    investigator: 'a',
    code: '09065',
  })
  const attached =
    s.pending?.question.prompt === 'prompt.pilotTarget' ? choose(s, 'choice.attachUpgrade') : s
  expect(attached.assets['01094']?.upgrades?.[0]?.code).toBe('09065')
  expect(upgradeSlotAssignments(attached, 'a')).toEqual([
    { host: '01094', upgrade: '09065', slots: ['hand', 'accessory'] },
  ])
  const filled = withAsset(withAsset(withAsset(attached, '01087'), '01030'), '01075')
  expect(put(filled, '01087').pending?.question.prompt).toBe('prompt.freeSlot')
  expect(put(filled, 'pocket-test').pending?.question.prompt).not.toBe('prompt.freeSlot')
  expect(upgradeSlotAssignments(put(filled, 'pocket-test'), 'a')[0]?.used?.slot).toBe('accessory')
  const extra = put(filled, '03031')
  const usage = upgradeSlotAssignments(extra, 'a')
  expect(usage).toHaveLength(1)
  expect(usage[0]?.used?.slot).toBe('hand')
  expect(extra.assets[usage[0]!.used!.asset]?.code).toBe('03031')
  expect(Object.values(extra.assets).some((a) => a.code === '03031')).toBe(true)
  expect(put(extra, 'pocket-test').pending?.question.prompt).toBe('prompt.freeSlot')
  for (const m of [
    { type: 'DiscardUpgrade', asset: '01094', index: 0 },
    { type: 'DiscardAsset', asset: '01094' },
  ] as const)
    expect(run(extra, m).pending?.question.prompt).toBe('prompt.freeSlot')
})
it('redirects non-Elite spawns, bars movement and expires on departure', () => {
  const s = play(game(), '50004')
  const spawned = run(s, spawnAt('A', ghoul, 'a'))
  const e = Object.values(spawned.enemies)[0]!
  expect(e.location).toBe('B')
  expect(e.engagedWith).toBeNull()
  expect(
    run(spawned, { type: 'MoveEnemy', enemy: e.id, location: 'A' }).enemies[e.id]?.location,
  ).toBe('B')
  expect(
    Object.values(run(s, spawnAt('A', { ...ghoul, traits: ['Elite'] })).enemies)[0]?.location,
  ).toBe('A')
  expect(me(run(s, { type: 'MoveTo', investigator: 'a', location: 'B' })).discard).toContain(
    '50004',
  )
  const isolated = run(
    { ...s, locations: { ...s.locations, A: { ...s.locations.A!, connections: [] } } },
    spawnAt('A'),
  )
  expect(Object.values(isolated.enemies)).toHaveLength(0)
  expect(isolated.encounterDiscard.at(-1)?.code).toBe(ghoul.code)
})
it('discards the owner’s Barricade when another investigator leaves', () => {
  const s = play(game(['a', 'b']), '50004')
  const moved = run(s, { type: 'MoveTo', investigator: 'b', location: 'B' })
  expect(me(moved).location).toBe('A')
  expect(me(moved).discard).toContain('50004')
  expect(Object.values(run(moved, spawnAt('A')).enemies)[0]?.location).toBe('A')
})
it('can pay for a Hex with a different oath and keep the reacting copy ready', () => {
  const s = run(withAsset(withAsset({ ...game(), interactive: true }, '11122'), '11121'), {
    type: 'ResolveEncounterCard',
    investigator: 'a',
    card: { kind: 'treachery', code: 'test-hex', name: 'Hex', traits: ['Hex'], keywords: [] },
  })
  const paid = choose(s, 'choice.discard', { card: 'Oath of Loyalty' })
  expect(paid.assets['11122']?.exhausted).toBe(false)
  expect(me(paid).discard).toContain('11121')
  expect(paid.encounterDiscard.at(-1)?.code).toBe('test-hex')
})
it('offers the oath during an encounter draw and discards both cards', () => {
  const s = run(withAsset({ ...game(), interactive: true }, '11122'), {
    type: 'ResolveEncounterCard',
    investigator: 'a',
    card: { kind: 'treachery', code: 'test-hex', name: 'Hex', traits: ['Hex'], keywords: [] },
  })
  const paid = choose(s, 'choice.discard')
  expect(me(paid).discard).toContain('11122')
  expect(paid.encounterDiscard.at(-1)?.code).toBe('test-hex')
  expect(Object.keys(paid.treacheries)).toHaveLength(0)
})
it('lets the lead choose between connected spawn destinations', () => {
  const s = play(game(), '50004')
  const locations = {
    ...s.locations,
    A: { ...s.locations.A!, connections: ['B', 'C'] },
    C: { ...s.locations.B!, id: 'C', name: 'Third room' },
  }
  const pending = run({ ...s, interactive: true, locations }, spawnAt('A'))
  expect(pending.pending?.question.prompt).toBe('prompt.chooseSpawnLocation')
  const resolved = choose(pending, 'choice.location', { location: 'Third room' })
  expect(Object.values(resolved.enemies)[0]?.location).toBe('C')
})
