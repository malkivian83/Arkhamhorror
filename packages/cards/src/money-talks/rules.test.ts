import {
  dispatch,
  canCommitFrom,
  commitIcons,
  skillTestValue,
  playerCardBehavior,
  type GameState,
} from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import { expect, it } from 'vitest'
import { game, patch, me } from '../dunwich-pilot/testing'
import './index'

function begin(code: string, by: string, resources: number) {
  let s = patch({ hand: ['01089', '01093'], resources: 2 })(game(['a', 'b']))
  s = patch({ hand: [], location: 'elsewhere' }, 'b')(s)
  s = patch({ hand: [code, '01089', '01093'], deck: ['01090'], resources }, by)(s)
  return dispatch(
    { ...s, pending: null, queue: [], interactive: true },
    {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'willpower',
      difficulty: 2,
      kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
    },
  )
}
const play = (s: GameState) => choose(s, 'ability.playCard', { card: 'Money Talks' })
it('level 0 only replaces your own test, rounding down without drawing', () => {
  expect(labels(begin('05029', 'b', 7))).not.toContain('ability.playCard')
  const s = play(begin('05029', 'a', 5))
  expect(s.skillTest?.skill).toBe('resource')
  expect(skillTestValue(s).base).toBe(2)
  expect(me(s).deck).toEqual(['01090'])
  expect(me(s).discard).toContain('05029')
  expect(canCommitFrom(s, 'a', '01089')).toBe(false)
  expect(canCommitFrom(s, 'a', '01093')).toBe(true)
  expect(commitIcons(s, s.skillTest!, '01089', 'a', 'committed')).toBe(0)
  expect(commitIcons(s, s.skillTest!, '01093', 'a', 'committed')).toBe(2)
})
it('level 2 uses the distant payer’s pool and draws for the payer', () => {
  const s = play(begin('08054', 'b', 7))
  expect(s.skillTest).toMatchObject({ investigator: 'a', skill: 'resource' })
  expect(skillTestValue(s).base).toBe(3)
  expect(skillTestValue(patch({ resources: 4 }, 'b')(s)).base).toBe(2)
  expect(me(s).resources).toBe(2)
  expect(s.investigators[1]!.hand).toContain('01090')
  expect(
    playerCardBehavior('05029')!.handReactions!(
      s,
      { type: 'afterSkillTestInitiated', investigator: 'a' },
      'a',
    ),
  ).toEqual([])
})
it('allows a zero base', () => expect(skillTestValue(play(begin('05029', 'a', 1))).base).toBe(0))
