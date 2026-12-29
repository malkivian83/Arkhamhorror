// RR: Massive, Enemy Phase, Player Windows, Automatic Failure, Draw, Unique (Grimoire 1.2).
import { expect, it } from 'vitest'
import { createGame, dispatch, registerPlayerCard } from './index'
import type { GameState, Message } from './index'
import { choose, ghoul, spawnAt, testInvestigator, testScenario, throughSetup } from './testing'

const table = (players = ['a', 'b', 'c']): GameState => {
  const s = throughSetup(
    createGame({
      seed: 1,
      interactive: true,
      scenario: testScenario(),
      investigators: players.map((id) => testInvestigator(id)),
    }),
  )
  return players.length > 1 ? choose(s, 'choice.investigator', { name: 'A' }) : s
}
const run = (s: GameState, ...messages: Message[]) =>
  dispatch({ ...s, pending: null, queue: [] }, ...messages)
const prompt = (s: GameState) => s.pending?.question.prompt
const massive = { ...ghoul, name: 'Huge', damage: 1, horror: 0, keywords: ['massive' as const] }
const enemy = (s: GameState) => Object.values(s.enemies)[0]!
const damage = (s: GameState) => s.investigators.map((i) => i.damage)
const withEnemy = () => run(table(), spawnAt('A', massive, null))

it('the lead chooses the order of the attacks of a massive enemy, which then exhausts', () => {
  let s = run(withEnemy(), { type: 'EnemiesAttack' })
  expect(prompt(s)).toBe('prompt.chooseMassiveTarget')
  expect(s.pending!.investigator).toBe('a')
  s = choose(s, 'choice.investigator', { name: 'C' })
  expect(damage(s)).toEqual([0, 0, 1])
  expect(enemy(s).exhausted).toBe(false)
  s = choose(s, 'choice.investigator', { name: 'A' })
  // Only one investigator is left: nothing to choose.
  expect(damage(s)).toEqual([1, 1, 1])
  expect(enemy(s).exhausted).toBe(true)
})

it('a massive enemy exhausted by another ability stops its remaining attacks', () => {
  const s = withEnemy()
  const exhausted = { ...s, enemies: { [enemy(s).id]: { ...enemy(s), exhausted: true } } }
  expect(
    damage(run(exhausted, { type: 'MassiveAttacks', enemy: enemy(s).id, attacked: ['a'] })),
  ).toEqual([0, 0, 0])
})

// A fast ability usable in any window makes the windows visible.
registerPlayerCard({
  code: 'low-audit-fast',
  fastOptions: (_s, self) => [
    { key: 'low', investigator: self.owner, label: 'choice.lowAudit', then: [] },
  ],
})
const withFast = (s: GameState, owner = 'c'): GameState => ({
  ...s,
  assets: {
    fast: {
      id: 'fast',
      code: 'low-audit-fast',
      owner,
      damage: 0,
      horror: 0,
      exhausted: false,
      uses: 0,
    },
  },
})
const windowIn = (step: Extract<Message, { type: 'Step' }>['step']) =>
  prompt(run(withFast(table()), { type: 'Step', step })) === 'prompt.investigatorFast'

it('opens exactly the player windows of the phase charts', () => {
  for (const step of [
    'mythosEnds',
    'investigationBegins',
    'resolveAttacks',
    'enemyEnds',
    'upkeepBegins',
  ] as const)
    expect([step, windowIn(step)]).toEqual([step, true])
  // Alone, the turn menu follows the start of the investigation phase at once.
  const solo = run(withFast(table(['a']), 'a'), { type: 'Step', step: 'investigationBegins' })
  expect(prompt(solo)).toBeUndefined()
  for (const step of ['enemyBegins', 'upkeepEnds'] as const)
    expect([step, windowIn(step)]).toEqual([step, false])
})

it('opens a player window between the attacks against two investigators, not after the last', () => {
  let s = run(
    table(),
    spawnAt('A', { ...ghoul, name: 'One', damage: 1, horror: 0 }, 'a'),
    spawnAt('A', { ...ghoul, name: 'Two', damage: 1, horror: 0 }, 'b'),
  )
  s = run(withFast(s), { type: 'EnemiesAttack' })
  expect(prompt(s)).toBe('prompt.investigatorFast')
  expect(damage(s)).toEqual([1, 0, 0])
  s = choose(s, 'choice.skip')
  expect(damage(s)).toEqual([1, 1, 0])
  expect(s.pending).toBeNull()
})

const test = (...before: Message[]): GameState => {
  let s = run(table(), {
    type: 'BeginSkillTest',
    investigator: 'a',
    skill: 'willpower',
    difficulty: 1,
    kind: { type: 'effect', source: 'x', onSuccess: [], onFail: [], onFailEach: [] },
  })
  if (before.length) s = dispatch({ ...s, pending: null, queue: [...before, ...s.queue] })
  return s
}

it('an automatic failure known before revealing skips the chaos token', () => {
  const s = test({ type: 'ForceSkillTestFailure' })
  expect(s.skillTest).toMatchObject({ autoFail: true, noTokens: true, tokens: [] })
})

it('an empty chaos bag does not stop the game', () => {
  const s = dispatch(
    { ...table(), interactive: false, pending: null, queue: [], chaosBag: [] },
    {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'willpower',
      difficulty: 1,
      kind: {
        type: 'effect',
        source: 'x',
        onSuccess: [{ type: 'GainResources', investigator: 'a', amount: 7 }],
        onFail: [],
        onFailEach: [],
      },
    },
  )
  let end = s
  for (let n = 0; end.pending && end.skillTest && n < 9; n++)
    end = choose(end, end.pending.question.choices.at(-1)!.label)
  expect(end.skillTest).toBeNull()
  expect(end.investigators[0]!.resources).toBe(table().investigators[0]!.resources + 7)
})
