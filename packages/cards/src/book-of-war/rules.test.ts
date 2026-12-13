import { it, expect } from 'vitest'
import { dispatch, playerCardBehavior, playerCardDef, type GameState } from '@lcg/engine'
import { choose } from '@lcg/engine/testing'
import { game, me, patch, withAsset } from '../dunwich-pilot/testing'
const book = '11020',
  tactic = '01078'
const setup = () =>
  withAsset(
    patch({ hand: [tactic], discard: [], resources: 8, actionsRemaining: 3 })({
      ...game(['a', 'b']),
      activeTurn: 'a',
      phase: 'investigation',
      interactive: true,
      pending: null,
      queue: [],
    }),
    book,
  )
function end(s: GameState) {
  return dispatch({ ...s, pending: null, queue: [] }, { type: 'EndTurn', investigator: 'a' })
}
it('offers a reaction after a Tactic and returns it only at turn end', () => {
  const s = setup()
  expect(playerCardDef(book)).toMatchObject({
    unique: true,
    uses: { type: 'secret', count: 3 },
    slots: ['hand'],
  })
  const played = dispatch(s, { type: 'PlayCard', investigator: 'a', code: tactic })
  const paid = choose(played, 'choice.fieldAbility')
  expect(paid.assets[book]).toMatchObject({ uses: 2, exhausted: true })
  expect(me(paid).discard).toContain(tactic)
  expect(me(paid).hand).not.toContain(tactic)
  const returned = end(paid)
  expect(me(returned).hand).toEqual([tactic])
  expect(me(returned).discard).not.toContain(tactic)
  expect(me(end(patch({ discard: [] })(paid))).hand).not.toContain(tactic)
})
it('requires a ready tome, secret and the owner’s discarded Tactic', () => {
  const s = patch({ discard: [tactic, '01088'] })(setup()),
    asset = s.assets[book]!
  const options = (code = tactic, investigator = 'a', a = asset, state = s) =>
    playerCardBehavior(book)!.reactions!(state, { type: 'afterEventPlayed', investigator, code }, a)
  expect(options()).toHaveLength(1)
  expect(options('01088')).toHaveLength(0)
  expect(options(tactic, 'b')).toHaveLength(0)
  expect(options(tactic, 'a', { ...asset, exhausted: true })).toHaveLength(0)
  expect(options(tactic, 'a', { ...asset, uses: 0 })).toHaveLength(0)
  expect(options(tactic, 'a', asset, setup())).toHaveLength(0)
})
