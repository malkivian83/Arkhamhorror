// RR ST.2, ST.7–8, Victory Display, Revelation.
import {
  dispatch,
  canCommitFrom,
  skillTestValue,
  type GameState,
  type Message,
  type Treachery,
} from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import { game, patch } from '../dunwich-pilot/testing'
import { it, expect } from 'vitest'
import './index'
const eye = '06325',
  sacrifice = '06157'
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
function table(code: string) {
  let s = game(['a', 'b'])
  for (const by of ['a', 'b'])
    s = patch({ hand: [code], resources: 5, deck: ['01089', '01090', '01091'] }, by)(s)
  return s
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
it.each(['a', 'b'])('redirects source and token effects before drawing for %s', (recipient) => {
  const start = begin(table(sacrifice), 'other', 7)
  expect(canCommitFrom(start, 'a', sacrifice)).toBe(false)
  expect(canCommitFrom(patch({ location: 'B' }, 'b')(start), 'b', sacrifice)).toBe(false)
  expect(canCommitFrom(start, 'b', sacrifice)).toBe(true)
  let s = resolve(commit(start, sacrifice), false)
  expect(s.investigators.map((i) => i.resources)).toEqual([5, 3])
  expect(s.skillTest?.investigator).toBe('a')
  expect(s.pending?.investigator).toBe('b')
  s = choose(s, 'choice.investigator', { name: recipient.toUpperCase() })
  expect(s.investigators.map((i) => i.deck.length)).toEqual(recipient === 'a' ? [1, 3] : [3, 1])
  expect(s.investigators[1]!.discard).toContain(sacrifice)
})
it('redirects nested failure choices without changing third-party targets', () => {
  const s = commit(begin(table(sacrifice), 'curse', 1), sacrifice)
  const test = s.skillTest!
  if (test.kind.type !== 'effect') throw Error('expected effect')
  test.kind.onFail = [
    {
      type: 'ForEachPointFailed',
      then: [
        {
          type: 'Ask',
          investigator: 'a',
          question: {
            kind: 'chooseOne',
            alwaysAsk: true,
            prompt: 'prompt.pilotTarget',
            choices: [
              {
                label: 'choice.skip',
                then: [{ type: 'LoseResources', investigator: 'a', amount: 2 }],
              },
            ],
          },
        },
      ],
    },
  ]
  const pending = resolve(s, false)
  expect(pending.pending?.investigator).toBe('b')
  expect(choose(pending, 'choice.skip').investigators.map((i) => i.resources)).toEqual([5, 2])
})
it('does not draw on success', () => {
  const s = resolve(commit(begin(table(sacrifice), 'other'), sacrifice), true)
  expect(s.investigators.map((i) => i.deck.length)).toEqual([3, 3])
})
it('attaches the exact commitment to the right copy and scores other copies by title', () => {
  let s = table(eye)
  s.treacheries = {
    one: treachery('one'),
    two: treachery('two'),
    three: treachery('three', 'reprint'),
    other: treachery('other', 'other', 'Different'),
  }
  s.victoryDisplay = ['curse']
  s = commit(begin(s, 'two'), eye)
  expect(skillTestValue(s).icons).toBe(4)
  s = resolve(s, true)
  if (labels(s).includes('choice.card')) s = choose(s, 'choice.card')
  expect(s.victorySkills).toMatchObject([
    { treachery: 'two', occurrence: 2, owner: 'b', skill: eye },
  ])
  expect(s.treacheries.two).toBeUndefined()
  expect(s.treacheries.one).toBeDefined()
  expect(s.investigators[1]!.discard).not.toContain(eye)
  expect(skillTestValue(begin(s, 'one')).icons).toBe(4)
  expect(skillTestValue(begin(s, 'three')).icons).toBe(4)
  expect(skillTestValue(begin(s, 'other')).icons).toBe(0)
  const left = run(s, { type: 'VictoryToUnderAct', code: 'curse', victory: 0 })
  expect(left.investigators[1]!.discard).toContain(eye)
  expect(skillTestValue(begin({ ...left, victoryDisplay: ['curse', 'curse'] }, 'one')).icons).toBe(
    0,
  )
})
it.each([false, true])('discards normally without a successful treachery test (%s)', (success) => {
  const state = table(eye)
  if (!success) state.treacheries = { one: treachery('one') }
  const s = resolve(commit(begin(state, 'one'), eye), success)
  expect(s.victoryDisplay).toEqual([])
  expect(s.investigators[1]!.discard).toContain(eye)
})
const stars = '08034'
function written(top: string) {
  const s = patch({
    hand: [stars],
    discard: ['01089'],
    deck: [top, '01090', '01091'],
    resources: 3,
  })(game())
  return run({ ...s, activeTurn: 'a' }, { type: 'PlayCard', investigator: 'a', code: stars })
}
it('commits only the marked copy on each eligible test and expires at end of turn', () => {
  const s = written('01089')
  expect(s.investigators[0]!.writtenInStars).toEqual([{ code: '01089', occurrence: 2 }])
  const first = begin(s, 'first')
  expect(first.skillTest!.committed.map((c) => c.code)).toEqual(['01089'])
  expect(first.investigators[0]!.discard.filter((c) => c === '01089')).toHaveLength(1)
  const ended = run(first, { type: 'EndSkillTest' })
  const second = begin(ended, 'second')
  expect(second.skillTest!.committed.map((c) => c.code)).toEqual(['01089'])
  expect(
    run(ended, { type: 'EndTurn', investigator: 'a' }).investigators[0]!.writtenInStars,
  ).toBeUndefined()
})
it('does not follow a second copy if the marked one leaves discard', () => {
  const recovered = run(written('01089'), {
    type: 'DiscardToHand',
    investigator: 'a',
    code: '01089',
  })
  expect(recovered.investigators[0]!.discard).toContain('01089')
  expect(begin(recovered, 'none').skillTest!.committed).toHaveLength(0)
})
it('shuffles weaknesses back and leaves mismatched cards in discard', () => {
  const s = written('12097')
  expect(s.investigators[0]!.deck).toContain('12097')
  expect(s.investigators[0]!.writtenInStars).toBeUndefined()
  const wrong = begin(written('01090'), 'other')
  expect(wrong.skillTest!.committed).toHaveLength(0)
  expect(wrong.investigators[0]!.discard).toContain('01090')
})
