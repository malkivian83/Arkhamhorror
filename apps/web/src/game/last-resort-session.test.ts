// RR: Lasting Effects, Placing Clues; pending windows and blanked text survive saving.
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { applyInput, dispatch, type GameState } from '@lcg/engine'
import { throughSetup } from '@lcg/engine/testing'
import { decodeSession, session } from './session'
import { markOf } from './undo'
const save = (s: GameState) =>
  decodeSession(JSON.stringify(session(s, { base: s, inputs: [], marks: [markOf(s)] }, null)))
    .state!
function game(): GameState {
  const s = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['tommy-original'], 'standard', 3), 3, true),
  )
  return {
    ...s,
    pending: null,
    queue: [],
    interactive: true,
    phase: 'investigation',
    activeTurn: '06001',
    assets: {
      notes: {
        id: 'notes',
        code: '08116',
        owner: '06001',
        damage: 0,
        horror: 0,
        uses: 0,
        exhausted: false,
      },
    },
    investigators: s.investigators.map((i) => ({
      ...i,
      clues: 2,
      hand: [],
      deck: ['01088'],
      discard: [],
    })),
  }
}
it('retains a pending lethal assignment and resolves the same cancellation after loading', () => {
  let s = game()
  const i = s.investigators[0]!
  s = {
    ...s,
    investigators: s.investigators.map((x) => ({
      ...x,
      damage: x.health - 1,
      resources: 5,
      hand: ['04111'],
    })),
  }
  s = dispatch(s, { type: 'TakeDamage', investigator: i.id, damage: 3, horror: 0, direct: true })
  const loaded = save(s)
  expect(loaded).toEqual(s)
  const input = {
    investigator: s.pending!.investigator,
    choice: s.pending!.question.choices.findIndex((c) => c.label === 'ability.lastResort'),
  }
  const result = applyInput(loaded, input)
  expect(result).toEqual(applyInput(s, input))
  expect(result.assets.notes).toBeUndefined()
  expect(result.investigators[0]!.damage).toBe(i.health - 1)
})
