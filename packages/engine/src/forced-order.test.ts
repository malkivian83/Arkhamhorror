// RR: Forced Abilities. Simultaneous ones resolve in the order the lead investigator chooses,
// encounter cards before player cards.
import { expect, it } from 'vitest'
import { createGame, dispatch, registerEnemy, registerPlayerCard } from './index'
import type { Asset, GameState, Message } from './index'
import { choose, ghoul, spawnAt, testInvestigator, testScenario, throughSetup } from './testing'

const resource = (investigator: string, amount: number): Message => ({
  type: 'GainResources',
  investigator,
  amount,
})
for (const [code, amount] of [
  ['forced-order-one', 1],
  ['forced-order-two', 2],
  ['forced-order-twin', 2],
] as const)
  registerPlayerCard({
    code,
    forced: (_s, trigger) => (trigger.type === 'mythosPhaseEnds' ? [resource('a', amount)] : []),
  })
registerEnemy({
  code: 'forced-order-enemy',
  forced: (_s, trigger) => (trigger.type === 'mythosPhaseEnds' ? [resource('b', 5)] : []),
})

const asset = (id: string, code: string): Asset => ({
  id,
  code,
  owner: 'b',
  damage: 0,
  horror: 0,
  exhausted: false,
  uses: 0,
})
function table(codes: string[], interactive = true): GameState {
  const s = createGame({
    seed: 1,
    interactive,
    scenario: testScenario(),
    investigators: ['a', 'b'].map((id) => testInvestigator(id)),
  })
  const ready = interactive ? choose(throughSetup(s), 'choice.investigator', { name: 'A' }) : s
  return {
    ...ready,
    pending: null,
    queue: [],
    assets: Object.fromEntries(codes.map((c, i) => [`x${i}`, asset(`x${i}`, c)])),
  }
}
const end = (s: GameState) =>
  dispatch(
    { ...s, pending: null, queue: [] },
    {
      type: 'Forced',
      trigger: { type: 'mythosPhaseEnds' },
    },
  )
const gained = (before: GameState, after: GameState) =>
  after.investigators.map((i, n) => i.resources - before.investigators[n]!.resources)

it('the lead investigator chooses the order of simultaneous forced abilities', () => {
  const s = table(['forced-order-one', 'forced-order-two'])
  let next = end(s)
  expect(next.pending).toMatchObject({
    investigator: 'a',
    question: { prompt: 'prompt.orderForced' },
  })
  next = choose(next, 'choice.forcedFirst', { card: 'forced-order-two' })
  // The last one follows without asking.
  expect(next.pending?.question.prompt).not.toBe('prompt.orderForced')
  expect(gained(s, next)).toEqual([3, 0])
  const order = next.log.filter((l) => l.key === 'log.effectTriggered').map((l) => l.params?.source)
  expect(order.slice(-2)).toEqual(['forced-order-two', 'forced-order-one'])
})

it('does not ask about copies of a card, equal effects or cards of different precedence', () => {
  for (const codes of [
    ['forced-order-one'],
    ['forced-order-one', 'forced-order-one'],
    ['forced-order-two', 'forced-order-twin'],
  ])
    expect(end(table(codes)).pending?.question.prompt).not.toBe('prompt.orderForced')

  const s = dispatch(
    table(['forced-order-one']),
    spawnAt('A', { ...ghoul, code: 'forced-order-enemy', name: 'Forced enemy' }, null),
  )
  const next = end(s)
  expect(next.pending?.question.prompt).not.toBe('prompt.orderForced')
  expect(gained(s, next)).toEqual([1, 5])
  const order = next.log.filter((l) => l.key === 'log.effectTriggered').map((l) => l.params?.source)
  expect(order.slice(-2)).toEqual(['Forced enemy', 'forced-order-one'])
})
