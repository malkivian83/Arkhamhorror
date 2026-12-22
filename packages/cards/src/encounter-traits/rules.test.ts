// RR ST.2, ST.7–8, Victory Display, Revelation.
import {
  dispatch,
  validCustomizations,
  skillTestValue,
  type GameState,
  type Message,
  type Treachery,
} from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import { game, patch } from '../dunwich-pilot/testing'
import { it, expect } from 'vitest'
import './index'
const run = (s: GameState, ...ms: Message[]) => dispatch({ ...s, queue: [], pending: null }, ...ms)
const treachery = (id: string, code = 'curse', name = 'Curse'): Treachery => ({
  kind: 'treachery',
  id,
  code,
  name,
  keywords: [],
  placement: { type: 'limbo' },
})
function begin(s: GameState, source: string, difficulty = 2) {
  return run(
    { ...s, interactive: true, chaosBag: [0] },
    {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'willpower',
      difficulty,
      kind: {
        type: 'effect',
        source,
        onSuccess: [],
        onFail: [{ type: 'LoseResources', investigator: 'a', amount: 1 }],
        onFailEach: [],
      },
    },
  )
}
const commit = (s: GameState, code: string, by = 'b') =>
  run(s, { type: 'CommitCard', investigator: by, code })
function resolve(s: GameState, success: boolean) {
  return run(
    {
      ...s,
      skillTest: {
        ...s.skillTest!,
        succeeded: success,
        tokenOnFail: [{ type: 'LoseResources', investigator: 'a', amount: 1 }],
      },
    },
    { type: 'ApplySkillTestResults' },
    { type: 'EndSkillTest' },
  )
}

const code = '09101',
  traits = { 'trait:Monster': 0, 'trait:Terror': 0 }
const table = (options: Record<string, number> = {}) =>
  patch({ hand: [code], customizations: { [code]: { ...traits, ...options } } })(game())
it('requires distinct known traits and adds a specialist slot only on completion', () => {
  expect(validCustomizations([code])).toBe(false)
  for (const sheet of [
    { 'trait:Monster': 0, 'trait:Fake': 0 },
    { ...traits, specialistOne: 1 },
    { ...traits, 'trait:Human': 0 },
    { ...traits, 'trait:Monster': 1 },
  ])
    expect(validCustomizations([code], { [code]: sheet })).toBe(false)
  let s = run(table({ specialistTwo: 1 }), {
    type: 'RefineCard',
    code,
    investigator: 'a',
    option: 'specialistTwo',
  })
  expect(s.pending?.question.choices.some((c) => c.params?.trait === 'Monster')).toBe(false)
  s = choose(s, 'recordedTrait.Human', { trait: 'Human' })
  expect(s.investigators[0]?.customizations?.[code]).toEqual({
    ...traits,
    specialistTwo: 2,
    'trait:Human': 0,
  })
})
it('counts distinct matches and moves both cards without granting Eye of Truth icons', () => {
  const setup = {
    ...table({ mythosHardened: 4 }),
    treacheries: { x: { ...treachery('x'), traits: ['Monster', 'Terror', 'Monster'] } },
  }
  const s = commit(begin(setup, 'x'), code, 'a')
  expect(skillTestValue(s).icons).toBe(5)
  expect(skillTestValue(commit(begin(setup, 'other'), code, 'a')).icons).toBe(1)
  expect(labels(resolve(s, false))).not.toContain('choice.grizzledVictory')
  const end = choose(resolve(s, true), 'choice.grizzledVictory')
  expect(end.victoryDisplay).toEqual(['curse', code])
  expect(end.victorySkills ?? []).toEqual([])
  expect(end.investigators[0]!.discard).not.toContain(code)
})
it('attaches on success and applies Nemesis only against that enemy', () => {
  const enemy = {
    kind: 'enemy' as const,
    id: 'x',
    code: 'x',
    name: 'Beast',
    traits: ['Monster'],
    fight: 3,
    evade: 3,
    health: 5,
    maxHealth: 5,
    damageTaken: 0,
    damage: 1,
    horror: 1,
    keywords: [],
    location: 'A',
    engagedWith: 'a',
    exhausted: false,
  }
  const s = { ...table({ nemesis: 3 }), enemies: { x: enemy } }
  const evade = (state: GameState) =>
    run(
      { ...state, interactive: true },
      {
        type: 'BeginSkillTest',
        investigator: 'a',
        skill: 'agility',
        difficulty: 3,
        kind: { type: 'evade', enemy: 'x' },
      },
    )
  const test = commit(evade(s), code, 'a')
  expect(skillTestValue(test).icons).toBe(3)
  const result = choose(resolve(test, true), 'choice.grizzledAttach')
  expect(result.investigators[0]!.discard).not.toContain(code)
  expect(evade(result).skillTest?.difficulty).toBe(2)
  expect(begin(result, 'unrelated', 3).skillTest?.difficulty).toBe(3)
})
it('returns only one discarded copy per round on matching draws', () => {
  const draw = (s: GameState) =>
    run(
      { ...s, interactive: true, encounterDeck: [{ ...treachery('m'), traits: ['Terror'] }] },
      { type: 'DrawEncounterCard', investigator: 'a' },
    )
  const start = patch({ discard: [code, code], hand: [] })(table({ alwaysPrepared: 5 }))
  const s = choose(draw(start), 'choice.grizzledPrepare')
  expect(s.investigators[0]!.hand).toEqual([code])
  expect(labels(draw(s))).not.toContain('choice.grizzledPrepare')
})
