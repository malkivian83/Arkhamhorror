// RR: Lasting Effects, Placing Clues; pending windows and blanked text survive saving.
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { applyInput, dispatch, investigationBlocked, type GameState } from '@lcg/engine'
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
        code: '09045',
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
it('retains the source and actual number of placed clues in a pending Notes reaction', () => {
  let s = game()
  s = dispatch(s, {
    type: 'PlaceCluesOnLocation',
    investigator: '06001',
    amount: 2,
    effectSource: '09046',
  })
  expect(s.pending!.question.choices[0]!.label).toBe('ability.fieldEvidence')
  const loaded = save(s)
  expect(loaded).toEqual(s)
  const input = { investigator: s.pending!.investigator, choice: 0 }
  const result = applyInput(loaded, input)
  expect(result).toEqual(applyInput(s, input))
  expect(result.assets.notes!.uses).toBe(2)
})
it('retains blanked text through the round and restores it in the next round', () => {
  let s = game()
  const location = s.investigators[0]!.location!
  s = {
    ...s,
    treacheries: {
      door: {
        id: 'door',
        code: '01174',
        kind: 'treachery',
        name: 'Locked Door',
        keywords: [],
        placement: { type: 'location', location },
      },
    },
  }
  expect(investigationBlocked(s, location)).toBe(true)
  s = dispatch(
    s,
    { type: 'BlankTreacheryForRound', treachery: 'door' },
    {
      type: 'Ask',
      investigator: '06001',
      question: {
        kind: 'chooseOne',
        prompt: 'choice.test',
        choices: [
          { label: 'choice.skip', then: [] },
          { label: 'choice.test', then: [] },
        ],
      },
    },
  )
  const loaded = save(s)
  expect(loaded).toEqual(s)
  expect(investigationBlocked(loaded, location)).toBe(false)
  expect(investigationBlocked({ ...loaded, round: loaded.round + 1 }, location)).toBe(true)
})
