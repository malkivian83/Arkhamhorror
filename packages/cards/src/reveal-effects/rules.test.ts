import { expect, it } from 'vitest'
import {
  canPlayByEffect,
  dispatch,
  skillTestValue,
  playerCardBehavior,
  type GameState,
  type ChaosToken,
} from '@lcg/engine'
import { choose, labels, during } from '@lcg/engine/testing'
import { patch, withAsset } from '../dunwich-pilot/testing'
import { setup, investigate, enemy, sturdy } from '../basic-abilities/testing'
import './index'

const sense = '05322',
  sharp = '60327'
function reveal(hand: string[] = [], token: ChaosToken = 'skull') {
  const s = patch({ hand })(setup(sense, { enemy: null }))
  s.locations.A = { ...s.locations.A!, clues: 3, shroud: 3, connections: ['B'] }
  s.locations.B = {
    ...s.locations.B!,
    clues: 3,
    shroud: 2,
    revealed: true,
    connections: ['A', 'C'],
  }
  s.locations.C = { ...s.locations.B, id: 'C', name: 'Room C', shroud: 1, connections: ['B', 'D'] }
  s.locations.D = { ...s.locations.C, id: 'D', name: 'Room D', connections: ['C'] }
  const test = investigate(
    during(s, (x) => x),
    sense,
    'willpower',
  )
  expect(test.skillTest?.baseModifier).toBe(2)
  return choose({ ...test, chaosBag: [token] }, 'choice.revealToken')
}
it('uses either shroud up to distance two and keeps the original investigation', () => {
  const s = reveal()
  expect(s.pending!.question.choices.some((c) => c.params?.location === 'Room D')).toBe(false)
  expect(
    choose(s, 'choice.sixthAdditional', { location: 'Room C', shroud: 3 }).skillTest?.difficulty,
  ).toBe(3)
  const other = choose(s, 'choice.sixthAdditional', { location: 'Room C', shroud: 1 })
  expect(other.skillTest?.difficulty).toBe(1)
  const done = choose(other, 'choice.applyResults')
  expect(['A', 'B', 'C'].map((id) => done.locations[id]?.clues)).toEqual([2, 3, 2])
  expect(done.investigators[0]?.location).toBe('A')
  expect(done.skillTest).toBeFalsy()
  expect(labels(reveal([], 0))).not.toContain('choice.sixthAdditional')
})
it.each(['05033', '60420'])(
  '%s cancels only the Mystic effect or resolves it twice with fresh targets',
  (code) => {
    const s = reveal([code])
    expect(canPlayByEffect(s, 'a', code, 'hand')).toBe(false)
    const cancelled = choose(s, 'choice.inspireCancel')
    expect(cancelled.skillTest?.tokens).toEqual(['skull'])
    expect(cancelled.investigators[0]?.discard).toContain(code)
    expect(labels(cancelled)).not.toContain('choice.sixthAdditional')
    let twice = choose(s, 'choice.inspireRepeat')
    twice = choose(twice, 'choice.sixthAdditional', { location: 'Room C', shroud: 1 })
    expect(twice.pending?.question.choices.some((c) => c.params?.location === 'Room C')).toBe(false)
    twice = choose(twice, 'choice.sixthAdditional', { location: 'Room B', shroud: 2 })
    expect(twice.skillTest?.difficulty).toBe(2)
    expect(choose(twice, 'choice.applyResults').investigators[0]?.clues).toBe(3)
    expect(choose(s, 'choice.skip').investigators[0]?.hand).toContain(code)
  },
)
it('only upgraded Inspiration can respond to numeric, bless and curse effects', () => {
  for (const token of [0, 'bless', 'curse', 'elderSign', 'autoFail'] as const) {
    expect(playerCardBehavior('05033')!.inspireReveal!(token)).toBe(token === 'autoFail')
    expect(playerCardBehavior('60420')!.inspireReveal!(token)).toBe(true)
  }
})
function attack(gun: string) {
  let s: GameState = withAsset(setup(sharp, { enemy: { ...sturdy, fight: 4, evade: 1 } }), gun)
  s = withAsset(s, '01018')
  return dispatch(
    { ...s, pending: null, queue: [] },
    {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'combat',
      difficulty: 4,
      modifier: 2,
      source: gun,
      kind: { type: 'fight', enemy: enemy(s).id, extraDamage: 1 },
    },
  )
}
it.each([
  ['sharpAgility', 'agility', 4],
  ['sharpEvade', 'combat', 1],
  ['sharpBoth', 'agility', 1],
] as const)(
  'Sharpshooter %s preserves attack modifiers and exhausts once',
  (mode, skill, difficulty) => {
    const s = attack('01016')
    const test = choose(choose(s, 'choice.sharpshooter'), 'choice.' + mode)
    expect(test.assets[sharp]?.exhausted).toBe(true)
    expect(test.skillTest).toMatchObject({
      skill,
      difficulty,
      baseModifier: 2,
      kind: { type: 'fight' },
    })
    expect(skillTestValue(test).passive).toBe(1)
    expect(labels(attack('01020'))).not.toContain('choice.sharpshooter')
  },
)

it('offers only level one for a named numeric token on Recall the Future', () => {
  let s = patch({ hand: ['05033', '60420'] })(withAsset(setup(sense, { enemy: null }), '04158'))
  s = choose(investigate(s, sense, 'willpower'), 'choice.conditionalRecall')
  s = choose(s, 'choice.conditionalToken', { token: '0' })
  s = choose({ ...s, chaosBag: [0] }, 'choice.revealToken')
  expect(
    s
      .pending!.question.choices.filter((c) => c.label === 'choice.inspireRepeat')
      .map((c) => c.params?.level),
  ).toEqual([1])
  const twice = choose(s, 'choice.inspireRepeat')
  expect(twice.investigators[0]?.hand).toEqual(['05033'])
  expect(twice.skillTest?.baseModifier).toBe(6)
})
it.each([
  ['choice.inspireRepeat', 4],
  ['choice.inspireCancel', 2],
] as const)(
  'offers Inspiration for Sixth Sense before the Ritual Candles reaction (%s)',
  (option, modifier) => {
    let s = patch({ hand: ['05033'] })(withAsset(setup(sense, { enemy: null }), '02029'))
    s = choose({ ...investigate(s, sense, 'willpower'), chaosBag: ['skull'] }, 'choice.revealToken')
    // The effect of the test source resolves before "after you reveal" reactions.
    expect(labels(s)).not.toContain('ability.pilotCandle')
    expect(s.pending?.question.choices[0]?.params?.source).toBe('Sixth Sense')
    s = choose(s, 'choice.skip')
    if (labels(s).includes('choice.sixthAdditional')) s = choose(s, 'choice.skip')
    s = choose(s, 'ability.pilotCandle')
    expect(s.pending?.question.choices[0]?.params?.source).toBe('Ritual Candles')
    s = choose(s, option)
    expect(s.investigators[0]?.discard).toContain('05033')
    expect(s.skillTest?.tokens).toEqual(['skull'])
    expect(s.skillTest?.baseModifier).toBe(modifier)
  },
)
