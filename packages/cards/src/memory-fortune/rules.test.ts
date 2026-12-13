// RR Copy, costs, max per game, cancellation and exile.
import { it, expect } from 'vitest'
import { dispatch, playerCardBehavior, type GameState, type Message } from '@lcg/engine'
import { newTestGame, throughSetup, choose, spawnAt, ghoul } from '@lcg/engine/testing'
import '../index'
const base = (hand = ['03306'], discard = ['01036']): GameState => {
  const s = throughSetup(newTestGame({ players: ['a', 'b'] }))
  return {
    ...s,
    phase: 'investigation',
    interactive: true,
    queue: [],
    pending: null,
    activeTurn: 'a',
    investigators: s.investigators.map((i, n) => ({
      ...i,
      hand: n ? [] : hand,
      discard: n ? discard : [],
      resources: 5,
      location: 'A',
      actionsRemaining: 3,
    })),
  }
}
const run = (s: GameState, ...ms: Message[]) => dispatch({ ...s, queue: [], pending: null }, ...ms)
const copy = (s: GameState, copyAs = '01036') =>
  run(s, { type: 'PlayCard', investigator: 'a', code: '03306', copyAs, fastWindow: true })
const me = (s: GameState) => s.investigators[0]!
it('pays for the copied Insight and removes both physical cards exactly once', () => {
  const s = copy(base(undefined, ['01036', '01036']))
  expect(me(s).resources).toBe(4)
  expect(me(s).hand).toEqual([])
  expect(me(s).discard).toEqual([])
  expect(s.investigators[1]!.discard).toEqual(['01036'])
  expect(s.eventCopies).toEqual([])
  expect(me(s).roundSkillReplacements?.map((r) => r.from)).toEqual(['combat', 'agility'])
  expect(me(s).roundPlays?.codes).toContain('01036')
})
it('selects the investigator when two discards contain the same event', () => {
  const s = base()
  me(s).discard = ['01036']
  const next = choose(copy(s), 'choice.investigator', { name: me(s).name })
  expect(me(next).discard).toEqual([])
  expect(next.investigators[1]!.discard).toEqual(['01036'])
})
it('leaves both cards untouched without payment', () => {
  const s = base()
  me(s).resources = 0
  const next = copy(s)
  expect(me(next).hand).toEqual(['03306'])
  expect(next.investigators[1]!.discard).toEqual(['01036'])
})
it('excludes non-Insights, non-events and eliminated owners', () => {
  const s = base(undefined, ['01088', '01090', '01036'])
  const targets = playerCardBehavior('03306')!.copyEvents!
  expect(targets(s, 'a')).toEqual(['01036'])
  s.investigators[1]!.eliminated = true
  expect(targets(s, 'a')).toEqual([])
})
const fortune = () => base(['05237', '05237'], [])
const cancel = (s: GameState) => choose(s, 'ability.playCard')
it('cancels just one before agenda consequences, pays and exiles, once per game', () => {
  const s = fortune()
  const window = run(s, { type: 'PlaceDoom', amount: 2 })
  expect(window.doom).toBe(s.doom)
  const next = cancel(window)
  expect(next.doom).toBe(s.doom + 1)
  expect(me(next).resources).toBe(3)
  expect(next.exiled).toContainEqual({ investigator: 'a', code: '05237' })
  expect(me(next).discard).toEqual([])
  expect(run({ ...next, round: next.round + 1 }, { type: 'PlaceDoom', amount: 1 }).doom).toBe(
    s.doom + 2,
  )
})
it('preserves simultaneous horror at a location', () => {
  const next = cancel(
    run(fortune(), { type: 'PlaceLocationTokens', location: 'A', doom: 1, horror: 2 }),
  )
  expect(next.locations.A?.horror).toBe(2)
  expect(next.locations.A?.doom ?? 0).toBe(0)
})
it('intercepts doom on an enemy', () => {
  const s = run(fortune(), spawnAt('A', ghoul, 'a'))
  const enemy = Object.keys(s.enemies)[0]!
  const next = cancel(run(s, { type: 'PlaceDoomOnEnemy', enemy, amount: 2 }))
  expect(next.enemies[enemy]?.doom).toBe(1)
})
it('does not cancel doom placed on investigators', () => {
  const s = run(fortune(), { type: 'PlaceDoomOnInvestigator', investigator: 'a', amount: 1 })
  expect(me(s).doom).toBe(1)
  expect(s.exiled ?? []).toEqual([])
})

it('exiles the physical copy and leaves the original in its own zone', () => {
  const s = base(['03012'], [])
  Object.assign(me(s), { id: '03003', beneath: ['05237'], discard: ['05237'] })
  s.activeTurn = '03003'
  const next = choose(run(s, { type: 'PlaceDoom', amount: 1 }), 'ability.playEventCopy')
  expect(next.exiled).toContainEqual({ investigator: '03003', code: '03012' })
  expect(me(next).discard).toEqual(['05237'])
  expect(me(next).beneath).toEqual(['05237'])
  expect(next.doom).toBe(s.doom)
})
