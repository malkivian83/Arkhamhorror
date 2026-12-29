// RR: Bless/Curse, Replacement Effects. A replaced token reveal survives a saved session.
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { dispatch, registerPlayerCard, type GameState } from '@lcg/engine'
import { choose, throughSetup } from '@lcg/engine/testing'
import { decodeSession, session } from './session'
import { markOf } from './undo'

it('keeps the Book of Living Myths choice and its result after loading', () => {
  registerPlayerCard({
    code: 'test-reveal',
    effect: (_s, by, _step, d) => [
      { type: 'GainResources', investigator: by, amount: d.token === 'curse' ? 5 : 1 },
    ],
  })
  const initial = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['kohaku'], 'standard'), 7, true),
  )
  const clear = (s: GameState): GameState => ({ ...s, pending: null, queue: [] })
  const ready = dispatch(
    clear({ ...initial, interactive: true, activeTurn: '10012', chaosBag: [0, 0, 'curse'] }),
    { type: 'PutAssetIntoPlay', investigator: '10012', code: '10013' },
  )
  const pending = dispatch(clear(ready), {
    type: 'RevealTokenOutsideTest',
    investigator: '10012',
    then: { type: 'PlayerCardEffect', code: 'test-reveal', investigator: '10012', step: 'token' },
  })
  const loaded = decodeSession(
    JSON.stringify(session(pending, { base: pending, inputs: [], marks: [markOf(pending)] }, null)),
  ).state!
  const before = loaded.investigators[0]!.resources
  const after = choose(loaded, 'ability.livingMyths.curse')
  expect(after.investigators[0]!.resources).toBe(before + 5)
  expect(Object.values(after.assets).find((a) => a.code === '10013')!.exhausted).toBe(true)
})
