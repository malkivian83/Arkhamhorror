import { expect, it } from 'vitest'
import { dispatch, playerCardBehavior, type GameState } from '@lcg/engine'
import { game, me, play, patch } from '../dunwich-pilot/testing'
const code = '06160'
const ready = () => ({ ...game(['a', 'b']), defeatedEnemyHealthThisTurn: { a: 6, b: 5 } })
it('requires six health defeated by the active player this turn', () => {
  const can = playerCardBehavior(code)!.canPlay!
  const s = ready()
  expect(can(s, 'a')).toBe(true)
  expect(can({ ...s, activeTurn: 'b' }, 'a')).toBe(false)
  expect(can({ ...s, activeTurn: 'b' }, 'b')).toBe(false)
})
const award = (s: GameState) =>
  dispatch({ ...s, pending: null, queue: [] }, { type: 'EarnExperience', amount: 1, victory: true })
it('moves the event, ends the turn and pays only its player once at resolution', () => {
  const s = play(ready(), code)
  expect(s.victoryDisplay).toContain(code)
  expect(me(s).discard).not.toContain(code)
  expect(s.activeTurn).not.toBe('a')
  expect(s.experience ?? []).toEqual([])
  const mid = dispatch(
    { ...s, pending: null, queue: [] },
    { type: 'EarnExperience', amount: 1, investigator: 'a' },
  )
  expect(mid.experience?.[0]?.amount).toBe(1)
  const result = award(mid)
  expect(result.experience?.slice(1).map((x) => x.amount)).toEqual([2, 1])
  expect(
    award(result)
      .experience?.slice(-2)
      .map((x) => x.amount),
  ).toEqual([1, 1])
  expect(award(patch({ cannotEarnExperience: true })(s)).experience?.[0]?.amount).toBe(0)
})
it('stacks two copies for a fixed resolution award and ignores mid-scenario group XP', () => {
  const s = play({ ...ready(), scenarioMeta: { 'resolutionXP:a': 1 } }, code)
  const mid = dispatch({ ...s, pending: null, queue: [] }, { type: 'EarnExperience', amount: 1 })
  expect(mid.experience?.map((x) => x.amount)).toEqual([1, 1])
  const result = dispatch(
    {
      ...mid,
      pending: null,
      queue: [{ type: 'EndScenario', outcome: { type: 'resolution', resolution: 1 }, told: true }],
    },
    { type: 'EarnExperience', amount: 1 },
  )
  expect(result.experience?.slice(-2).map((x) => x.amount)).toEqual([3, 1])
})
