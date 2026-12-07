// RR: Simultaneous movement remains pending until the allocation is complete.
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { applyInput, dispatch, type GameState } from '@lcg/engine'
import { choose, throughSetup } from '@lcg/engine/testing'
import { decodeSession, session } from './session'
import { markOf } from './undo'
it('restores a partially chosen allocation without moving tokens twice', () => {
  const base = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['tommy-original'], 'standard', 3), 3, true),
  )
  let s: GameState = {
    ...base,
    pending: null,
    queue: [],
    interactive: true,
    phase: 'investigation',
    activeTurn: '06001',
    assets: {
      bracelet: {
        id: 'bracelet',
        code: '09024',
        owner: '06001',
        damage: 0,
        horror: 0,
        uses: 0,
        exhausted: false,
      },
    },
    investigators: base.investigators.map((i) => ({
      ...i,
      damage: 2,
      horror: 0,
      hand: ['10115'],
      deck: ['01088'],
      discard: [],
      actionsRemaining: 3,
    })),
  }
  s = dispatch(s, {
    type: 'TakeAction',
    investigator: '06001',
    action: { kind: 'play', card: '10115' },
  })
  s = choose(s, 'choice.rescueMoveDamage')
  expect(s.investigators[0]!.damage).toBe(2)
  expect(s.assets.bracelet!.damage).toBe(0)
  const loaded = decodeSession(
    JSON.stringify(session(s, { base: s, inputs: [], marks: [markOf(s)] }, null)),
  ).state!
  expect(loaded).toEqual(s)
  const input = {
    investigator: s.pending!.investigator,
    choice: s.pending!.question.choices.findIndex((c) => c.label === 'choice.rescueFinish'),
  }
  const result = applyInput(loaded, input)
  expect(result).toEqual(applyInput(s, input))
  expect(result.investigators[0]!.damage).toBe(1)
  expect(result.assets.bracelet!.damage).toBe(1)
})
