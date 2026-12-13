// RR Skill Tests, additional actions, max per turn and exile.
import { it, expect } from 'vitest'
import {
  dispatch,
  availableActions,
  playerCardBehavior,
  type GameState,
  type Message,
} from '@lcg/engine'
import { newTestGame, throughSetup, choose } from '@lcg/engine/testing'
import '../index'
const base = (): GameState => {
  const s = throughSetup(newTestGame({ players: ['a', 'b'] }))
  return {
    ...s,
    phase: 'investigation',
    interactive: false,
    queue: [],
    pending: null,
    activeTurn: 'a',
    chaosBag: [0],
    locations: Object.fromEntries(
      Object.entries(s.locations).map(([id, l]) => [id, { ...l, revealed: true, clues: 3 }]),
    ),
    investigators: s.investigators.map((i, n) => ({
      ...i,
      hand: n ? [] : ['10047'],
      discard: [],
      resources: 5,
      location: 'B',
      actionsRemaining: 3,
      clues: 0,
    })),
  }
}
const me = (s: GameState) => s.investigators[0]!
const sprint = (s: GameState) =>
  dispatch(s, { type: 'TakeAction', investigator: 'a', action: { kind: 'play', card: '10047' } })
const end: Message = { type: 'EndTurn', investigator: 'a' }
const lose = (s: GameState, by = 'a') =>
  dispatch(s, {
    type: 'BeginSkillTest',
    investigator: by,
    skill: 'combat',
    difficulty: 8,
    kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
  })
it('spends two actions and a resource and investigates each eligible location once without moving', () => {
  const s = sprint(base())
  expect(me(s).actionsRemaining).toBe(1)
  expect(me(s).resources).toBe(4)
  expect(me(s).clues).toBe(3)
  expect(me(s).location).toBe('B')
  expect(Object.values(s.locations).map((l) => l.clues)).toEqual([2, 2, 2])
  expect(s.skillTest).toBeNull()
})
it('requires the extra action before play', () => {
  const s = base()
  me(s).actionsRemaining = 1
  expect(availableActions(s, 'a').some((a) => a.kind === 'play' && a.card === '10047')).toBe(false)
})
it('stops at the first failure in ascending shroud order', () => {
  const s = base()
  s.locations.A!.shroud = 5
  s.locations.B!.shroud = 6
  const next = sprint(s)
  expect(next.locations.C!.clues).toBe(2)
  expect(next.locations.A!.clues).toBe(3)
  expect(next.failedTestsThisTurn).toBe(1)
})
it('offers only tied lowest locations and rechecks the remaining map after success', () => {
  const s = base()
  s.locations.A!.shroud = 1
  const first = sprint(s)
  expect(first.pending?.question.choices.map((c) => c.params?.location).sort()).toEqual([
    'Room A',
    'Room C',
  ])
  first.locations.C!.revealed = false
  const next = choose(first, 'choice.location', { location: 'Room A' })
  expect(me(next).clues).toBe(2)
  expect(next.locations.C!.clues).toBe(3)
})
it('does not start without eligible revealed locations', () => {
  const s = base()
  for (const l of Object.values(s.locations)) l.revealed = false
  expect(playerCardBehavior('10047')!.canPlay!(s, 'a')).toBe(false)
})
it('counts only final failures during the testing investigator’s own turn', () => {
  const s = lose(base(), 'b')
  expect(s.failedTestsThisTurn ?? 0).toBe(0)
  expect(lose(lose(s)).failedTestsThisTurn).toBe(2)
})
it('offers another investigator an extension before turn end and exiles the event once', () => {
  const s = lose(lose(base()))
  me(s).actionsRemaining = 0
  const helper = s.investigators[1]!
  helper.hand = ['09110', '09110']
  helper.location = 'A'
  const window = dispatch({ ...s, interactive: true }, end)
  expect(window.pending?.investigator).toBe('b')
  const next = choose(window, 'ability.playCard')
  expect(next.activeTurn).toBe('a')
  expect(me(next).actionsRemaining).toBe(2)
  expect(next.investigators[1]!.resources).toBe(4)
  expect(next.exiled).toEqual([{ investigator: 'b', code: '09110' }])
  const done = choose(next, 'action.endTurn')
  expect(done.activeTurn).toBeNull()
  expect(done.failedTestsThisTurn).toBe(0)
  expect(done.exiled).toHaveLength(1)
})
it('does not offer an extension without a failure', () => {
  const s = base()
  me(s).hand = ['09110']
  expect(dispatch({ ...s, interactive: true }, end).activeTurn).toBeNull()
})
