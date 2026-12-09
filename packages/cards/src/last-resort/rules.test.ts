// RR: Damage and Horror D.1–D.2, Cancel, Defeat, Ownership and Control.
import { expect, it } from 'vitest'
import {
  dispatch,
  effectiveVitals,
  playableCards,
  registerScenario,
  type GameState,
} from '@lcg/engine'
import { choose } from '@lcg/engine/testing'
import { game as base, me, patch, withAsset } from '../dunwich-pilot/testing'
import '../index'
const game = () =>
  patch({ hand: ['04111'], resources: 8, damage: 0, horror: 0 })({
    ...base(['a', 'b']),
    queue: [],
    pending: null,
    interactive: true,
    phase: 'investigation',
    activeTurn: 'a',
  })
const hit = (s: GameState, damage: number, horror = 0, direct = true) =>
  dispatch(
    { ...s, queue: [], pending: null },
    { type: 'TakeDamage', investigator: 'a', damage, horror, ...(direct ? { direct: true } : {}) },
  )
const labels = (s: GameState) => s.pending?.question.choices.map((c) => c.label) ?? []
const cancel = (s: GameState, damage: number, horror = 0) =>
  choose(s, 'choice.windowCancel', { damage, horror })
const fatal = (s = game()) => patch({ damage: effectiveVitals(s, me(s)).health - 1 })(s)
it('Perseverance cancels all four assigned points rather than only the lethal excess, before placement', () => {
  let s = hit(fatal(), 4)
  expect(me(s).damage).toBe(me(s).health - 1)
  s = choose(s, 'ability.playCard')
  s = cancel(s, 4)
  expect(me(s)).toMatchObject({ damage: me(s).health - 1, eliminated: false, resources: 6 })
  expect(me(s).discard).toContain('04111')
})
it('cancellation has a combined cap of four damage and horror and never heals older tokens', () => {
  let s = game()
  const v = effectiveVitals(s, me(s))
  s = patch({ damage: v.health - 1, horror: v.sanity - 1 })(s)
  s = choose(hit(s, 3, 3), 'ability.playCard')
  expect(
    s
      .pending!.question.choices.filter((c) => c.params?.damage !== undefined)
      .every((c) => Number(c.params!.damage) + Number(c.params!.horror) <= 4),
  ).toBe(true)
  s = cancel(s, 2, 2)
  expect(me(s).damage).toBe(v.health)
  expect(me(s).horror).toBe(v.sanity)
  s = choose(s, 'choice.physicalTrauma')
  expect(me(s).eliminated).toBe(true)
})
it('no reaction for nonlethal assignment and no normal action play', () => {
  expect(labels(hit(game(), 1))).not.toContain('ability.playCard')
  expect(playableCards(game(), 'a', false)).not.toContain('04111')
})
it('does not react to token movement or a non-damage defeat', () => {
  const s = dispatch(game(), { type: 'DefeatInvestigator', investigator: 'a' })
  expect(labels(s)).not.toContain('ability.playCard')
})
it('Talisman cancels two combined points and discards as a cost', () => {
  let s = withAsset(patch({ hand: [] })(fatal()), '08116', { id: 't' })
  s = choose(hit(s, 2), 'ability.lastResort')
  expect(s.assets.t).toBeUndefined()
  s = cancel(s, 2)
  expect(me(s).eliminated).toBe(false)
  expect(me(s).discard).toContain('08116')
})
it('a second Talisman remains available only while the residual assignment is still lethal', () => {
  let s = withAsset(withAsset(patch({ hand: [] })(fatal()), '08116', { id: 't1' }), '08116', {
    id: 't2',
  })
  s = cancel(choose(hit(s, 4), 'ability.lastResort'), 2)
  expect(labels(s)).toContain('ability.lastResort')
  s = cancel(choose(s, 'ability.lastResort'), 2)
  expect(me(s).eliminated).toBe(false)
})
it('after a cancellation makes the assignment safe, no other Talisman can react', () => {
  let s = withAsset(withAsset(patch({ hand: [] })(fatal()), '08116', { id: 't1' }), '08116', {
    id: 't2',
  })
  s = cancel(choose(hit(s, 2), 'ability.lastResort'), 2)
  expect(Object.keys(s.assets)).toHaveLength(1)
  expect(labels(s)).not.toContain('ability.lastResort')
})
it('a full distribution to the investigator is collected before checking lethality even with an available soaker', () => {
  let s = withAsset(fatal(), '01021', { id: 'dog' })
  s = hit(s, 3, 0, false)
  for (let n = 0; n < 3; n++) s = choose(s, 'choice.assignToInvestigator')
  expect(me(s).damage).toBe(me(s).health - 1)
  s = cancel(choose(s, 'ability.playCard'), 3)
  expect(me(s).eliminated).toBe(false)
  expect(s.assets.dog!.damage).toBe(0)
})
it('only points assigned to the investigator can be cancelled, not points assigned to an asset', () => {
  let s = withAsset(fatal(), '01021', { id: 'dog' })
  s = hit(s, 3, 0, false)
  s = choose(s, 'choice.assignToAsset')
  s = choose(s, 'choice.assignToInvestigator')
  s = choose(s, 'choice.assignToInvestigator')
  s = choose(s, 'ability.playCard')
  expect(s.pending!.question.choices.some((c) => c.params?.damage === 3)).toBe(false)
  s = cancel(s, 2)
  expect(s.assets.dog!.damage).toBe(1)
  expect(me(s).eliminated).toBe(false)
})
it('Talisman can enter under a local investigator’s control with the original owner preserved', () => {
  let s = patch({ hand: ['08116'] })(game())
  s = dispatch(s, { type: 'PlayCard', investigator: 'a', code: '08116', asFast: true })
  s = choose(s, 'choice.investigator', { name: s.investigators[1]!.name })
  const a = Object.values(s.assets).find((a) => a.code === '08116')!
  expect(a).toMatchObject({ owner: 'b', originalOwner: 'a' })
  expect(me(s).resources).toBe(6)
})
it('Talisman cannot be played during another investigator’s turn', () => {
  expect(
    playableCards({ ...patch({ hand: ['08116'] })(game()), activeTurn: 'b' }, 'a', true),
  ).not.toContain('08116')
})
it('a cancelled assignment creates no after-damage reaction', () => {
  registerScenario({
    id: 'last-resort-observe',
    forced: (_s, t) =>
      t.type === 'afterTakeDamage' ? [{ type: 'PlaceDoom', amount: t.damage + t.horror }] : [],
  })
  let s = { ...fatal(), scenarioId: 'last-resort-observe' }
  s = cancel(choose(hit(s, 3), 'ability.playCard'), 3)
  expect(s.doom).toBe(0)
})
it('skipping the reaction still places the full assignment and defeats normally', () => {
  const s = choose(hit(fatal(), 2), 'choice.skip')
  expect(me(s).eliminated).toBe(true)
})

it('opens the lethal-assignment window for an event playable from discard through Wendy’s Amulet', () => {
  let s = withAsset(patch({ hand: [], discard: ['04111'] })(fatal()), '01014', { id: 'amulet' })
  s = hit(s, 3)
  expect(labels(s)).toContain('ability.playCard')
  s = cancel(choose(s, 'ability.playCard'), 3)
  expect(me(s).eliminated).toBe(false)
  expect(me(s).deck).toContain('04111')
})
it('opens the lethal-assignment window for Painted World copying a stored Perseverance', () => {
  let s: GameState = {
    ...base(['a', 'b']),
    queue: [],
    pending: null,
    interactive: true,
    phase: 'investigation' as const,
    activeTurn: '03003',
  }
  s = { ...s, investigators: s.investigators.map((i, n) => (n === 0 ? { ...i, id: '03003' } : i)) }
  s = patch(
    {
      hand: ['03012'],
      beneath: ['04111'],
      resources: 8,
      damage: effectiveVitals(s, s.investigators[0]!).health - 1,
    },
    '03003',
  )(s)
  s = dispatch(s, { type: 'TakeDamage', investigator: '03003', damage: 3, horror: 0, direct: true })
  expect(labels(s)).toContain('ability.playEventCopy')
  s = cancel(choose(s, 'ability.playEventCopy'), 3)
  expect(me(s)).toMatchObject({ eliminated: false, resources: 6, beneath: ['04111'] })
  expect(me(s).discard).not.toContain('03012')
})
