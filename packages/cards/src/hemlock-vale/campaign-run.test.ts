import { describe, expect, it } from 'vitest'
import {
  campaignLost,
  currentScenario,
  finishScenario,
  newCampaign,
  startScenario,
  type Campaign,
} from '../campaign'
import { playRandomlyToEnd } from '../scenario-testing'
import { FATE_OF_THE_VALE } from './fate-of-the-vale'

/** Juega la campaña entera con decisiones al azar, guardando y cargando entre escenarios. */
function playCampaign(players: number, seed: number): Campaign {
  let campaign = newCampaign(
    'the-feast-of-hemlock-vale',
    (['daniela', 'joe', 'trish', 'dexter'] as const).slice(0, players),
    'easy',
    seed,
  )
  for (let n = 0; n < 16 && currentScenario(campaign) && !campaignLost(campaign); n++) {
    // Al azar mueren pronto: se les devuelve la salud para recorrer la ruta.
    const investigators = Object.fromEntries(
      Object.entries(campaign.log.investigators).map(([id, i]) => [
        id,
        { ...i, killed: false, insane: false, physicalTrauma: 0, mentalTrauma: 0 },
      ]),
    )
    campaign = { ...campaign, log: { ...campaign.log, investigators } }
    const game = playRandomlyToEnd(startScenario(campaign, seed * 100 + n), seed + n, 6000)
    campaign = JSON.parse(JSON.stringify(finishScenario(campaign, game))) as Campaign
  }
  return campaign
}

describe('La fiesta del Valle de la Cicuta, de principio a fin', () => {
  it.each([
    [1, 4],
    [2, 8],
    [3, 13],
    [4, 21],
  ])(
    '%i investigador(es): la ruta termina en El destino del Valle',
    (players, seed) => {
      const campaign = playCampaign(players, seed)
      const played = campaign.results.map((r) => r.scenario)
      expect(played.at(-1)).toBe(FATE_OF_THE_VALE)
      expect(new Set(played).size).toBeGreaterThanOrEqual(8)
      expect(campaign.log.valley).toMatchObject({ day: 3, time: 'night' })
      expect(campaign.log.notes.some((n) => ['campaignWon', 'campaignLost'].includes(n))).toBe(true)
    },
    60_000,
  )
})
