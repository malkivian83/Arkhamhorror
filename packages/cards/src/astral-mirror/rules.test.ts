import { expect, it } from 'vitest'
import { availableActions, dispatch, slotCapacity, type GameState } from '@lcg/engine'
import { game, me, patch, play, withAsset } from '../dunwich-pilot/testing'
const mirror = '09091',
  hand = '01087',
  arcane = '01060'
const base = () => withAsset(game(), mirror)
function fill(s: GameState, code: string, n: number) {
  for (let i = 0; i < n; i++) s = withAsset(s, code, { id: code + i })
  return s
}
const put = (s: GameState, code: string) =>
  dispatch(
    { ...s, queue: [], pending: null },
    { type: 'PutAssetIntoPlay', investigator: 'a', code },
  )
it('shares only unused arcane capacity with hands and checks both directions on entry', () => {
  const s = base()
  expect(slotCapacity(s, 'a', 'hand')).toBe(4)
  expect(slotCapacity(withAsset(s, arcane), 'a', 'hand')).toBe(3)
  expect(slotCapacity(fill(s, arcane, 2), 'a', 'hand')).toBe(2)
  expect(put(fill(s, hand, 3), hand).pending?.question.prompt).not.toBe('prompt.freeSlot')
  expect(put(fill(s, hand, 4), arcane).pending?.question.prompt).toBe('prompt.freeSlot')
  expect(put(fill(s, arcane, 2), arcane).pending?.question.prompt).toBe('prompt.freeSlot')
  expect(put(fill(fill(s, arcane, 2), hand, 2), hand).pending?.question.prompt).toBe(
    'prompt.freeSlot',
  )
})
it('checks capacity when the mirror leaves play', () => {
  const s = dispatch(
    { ...fill(base(), hand, 3), pending: null, queue: [] },
    { type: 'DiscardAsset', asset: mirror },
  )
  expect(s.pending?.question.prompt).toBe('prompt.freeSlot')
})
it('pays for a hand asset once, preserving ordinary actions but counting the play', () => {
  const s = base(),
    first = play(s, hand)
  expect(me(first).actionsRemaining).toBe(me(s).actionsRemaining)
  expect(me(first).handPlayActionsUsed).toBe(1)
  expect(me(play(first, hand)).actionsRemaining).toBe(me(s).actionsRemaining - 1)
  expect(me(play(s, arcane)).actionsRemaining).toBe(me(s).actionsRemaining - 1)
})
it('offers only a hand asset when ordinary actions run out', () => {
  const s = patch({ hand: [hand, arcane, '01088'], resources: 10, actionsRemaining: 0 })(base())
  expect(availableActions(s, 'a')).toEqual([expect.objectContaining({ kind: 'play', card: hand })])
  expect(availableActions(patch({ handPlayActionsUsed: 1 })(s), 'a')).toEqual([])
})
it('converts an empty spell-only slot into an unrestricted hand slot', () => {
  const s = withAsset(base(), '60410')
  expect(slotCapacity(s, 'a', 'hand')).toBe(5)
  expect(put(fill(s, hand, 4), hand).pending?.question.prompt).not.toBe('prompt.freeSlot')
  expect(put(fill(s, hand, 5), arcane).pending?.question.prompt).toBe('prompt.freeSlot')
})
