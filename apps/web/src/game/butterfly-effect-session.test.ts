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
        code: '07160',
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
it('preserves the symbol-reveal window and the chosen participant through saving', () => {
  let s = game()
  const id = s.investigators[0]!.id
  s = {
    ...s,
    assets: {},
    chaosBag: ['skull'],
    investigators: s.investigators.map((i) => ({ ...i, hand: ['07160', '01090'], resources: 4 })),
  }
  s = dispatch(s, {
    type: 'BeginSkillTest',
    investigator: id,
    skill: 'intellect',
    difficulty: 2,
    kind: { type: 'effect', source: 'Butterfly test', onSuccess: [], onFail: [], onFailEach: [] },
  })
  s = dispatch({ ...s, pending: null, queue: [] }, { type: 'RevealChaosToken' })
  s = applyInput(s, {
    investigator: id,
    choice: s.pending!.question.choices.findIndex((c) => c.label === 'ability.playCard'),
  })
  s = applyInput(s, { investigator: id, choice: 0 })
  const loaded = save(s)
  expect(loaded).toEqual(s)
  const input = {
    investigator: s.pending!.investigator,
    choice: s.pending!.question.choices.findIndex((c) => c.label === 'choice.commit'),
  }
  const result = applyInput(loaded, input)
  expect(result).toEqual(applyInput(s, input))
  expect(result.skillTest!.committed.some((c) => c.code === '01090')).toBe(true)
})
