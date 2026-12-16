import { newCampaign, startScenario, type Campaign } from '@lcg/cards'
import { applyInput, type GameState, type PlayerInput } from '@lcg/engine'
import { it, expect } from 'vitest'
import team from '../../../../docs-proyecto/evidencias/equipo-normal-spreading-flames-278.json'
import { decodeSession, session } from './session'

it('restores a pre-1.2 automatic elder sign only after an exact replay', () => {
  const campaign = team.campaign as unknown as Campaign
  const base = startScenario(campaign, team.seed)
  const inputs = team.inputs.filter(
    (_, i) => team.transcript[i]?.prompt !== 'prompt.elderSignDamage',
  ) as PlayerInput[]
  expect(inputs).toHaveLength(245)
  const state = inputs.reduce<GameState>((s, i) => applyInput(s, i), {
    ...base,
    legacyReplay: true,
  })
  delete state.legacyReplay
  expect(state.outcome).toEqual(team.outcome)
  expect(state.campaignLog).toEqual(team.log)
  const saved = session(state, { base, inputs, marks: [] }, campaign)
  const loaded = decodeSession(JSON.stringify(saved))
  expect(loaded.history?.inputs).toEqual([])
  expect(loaded.history?.base).toEqual(loaded.state)
  expect(decodeSession(JSON.stringify(loaded))).toEqual(loaded)
  state.round++
  expect(() => decodeSession(JSON.stringify(saved))).toThrow()
}, 30000)

it('round trips a mixed team and rejects unknown lists or inconsistent settings', () => {
  const c = newCampaign(
    'brethren-of-ash',
    ['daniela', 'pete'],
    'easy',
    1,
    [],
    [],
    undefined,
    undefined,
    ['12001'],
  )
  const base = startScenario(c, 1)
  const raw = JSON.stringify(session(base, { base, inputs: [], marks: [] }, c))
  expect(decodeSession(raw).state?.investigators.map((i) => i.taboo)).toEqual(['1.2', undefined])
  expect(() => decodeSession(raw.replaceAll('"1.2"', '"9.9"'))).toThrow()
  delete c.investigators[0]!.taboo
  expect(() =>
    decodeSession(JSON.stringify(session(base, { base, inputs: [], marks: [] }, c))),
  ).toThrow()
})
