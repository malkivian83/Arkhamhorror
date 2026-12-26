import { describe, expect, it } from 'vitest'
import {
  campaignLost,
  canPlayNext,
  newCampaign,
  replaceableMembers,
  replaceInvestigator,
  replacementOptions,
  startScenario,
  type Campaign,
} from './campaign'
import { starterDeck, starterInvestigator } from './core-2026/player-cards'
import './index'
import { CLASP_OF_BLACK_ONYX } from './the-path-to-carcosa/echoes-assets'

const JOE = starterInvestigator('joe').id
const TRISH = starterInvestigator('trish').id
const DANIELA = starterInvestigator('daniela').id

/** Marca a los investigadores como enloquecidos; el primero lleva el Broche. */
function insane(campaign: Campaign, ids: string[], clasp = false): Campaign {
  const investigators = { ...campaign.log.investigators }
  for (const [n, id] of ids.entries())
    investigators[id] = {
      ...investigators[id]!,
      insane: true,
      storyAssets: clasp && n === 0 ? [CLASP_OF_BLACK_ONYX] : [],
    }
  return { ...campaign, log: { ...campaign.log, investigators } }
}

describe('campaign: replacing investigators who left', () => {
  const start = newCampaign('the-path-to-carcosa', ['joe', 'trish'], 'standard')

  it('everyone insane is not a loss while new investigators remain', () => {
    const out = insane(start, [JOE, TRISH], true)
    expect(replaceableMembers(out)).toEqual([JOE, TRISH])
    expect(campaignLost(out)).toBe(false)
    expect(canPlayNext(out)).toBe(false)
  })

  it('La noche más larga: el sustituto hereda la mitad de la experiencia del caído', () => {
    const vale = newCampaign('the-feast-of-hemlock-vale', ['joe', 'trish'], 'standard')
    const after = (scenario: string) => ({
      ...vale,
      results: [
        {
          scenario: 'x',
          outcome: { type: 'resolution', resolution: 1 } as const,
          xp: { [JOE]: 4 },
        },
        { scenario, outcome: { type: 'resolution', resolution: 1 } as const, xp: { [JOE]: 3 } },
      ],
      log: {
        ...vale.log,
        investigators: {
          ...vale.log.investigators,
          [JOE]: { ...vale.log.investigators[JOE]!, killed: true },
        },
      },
    })
    const xp = (scenario: string) =>
      replaceInvestigator(after(scenario), JOE, 'daniela').log.investigators[DANIELA]!.xp
    expect(xp('hemlock-vale-longest-night') - xp('hemlock-vale-silent-heath')).toBe(4)
  })

  it('allows the replacement to opt in independently', () => {
    const next = replaceInvestigator(insane(start, [JOE], true), JOE, 'daniela', 1, true)
    expect(next.investigators.find((i) => i.id === DANIELA)?.taboo).toBe('1.2')
    expect(next.investigators.find((i) => i.id === TRISH)?.taboo).toBeUndefined()
  })
  it('the newcomer gets a level 0 deck, no experience and the Clasp left behind', () => {
    const out = insane(start, [JOE, TRISH], true)
    const next = replaceInvestigator(out, JOE, 'daniela')
    expect(next.investigators.map((i) => i.id)).toEqual([JOE, TRISH, DANIELA])
    expect(next.investigators[2]!.deck).toEqual(starterDeck('daniela'))
    expect(next.log.investigators[DANIELA]).toMatchObject({ xp: 0, physicalTrauma: 0 })
    expect(next.log.investigators[DANIELA]!.storyAssets).toEqual([CLASP_OF_BLACK_ONYX])
    expect(next.log.investigators[JOE]!.storyAssets).toEqual([])
    expect(replaceableMembers(next)).toEqual([TRISH])
    // Campaign Play: each player chooses a replacement before the next scenario.
    expect(canPlayNext(next)).toBe(false)
    expect(() => startScenario(next, 3)).toThrow()
    const ready = replaceInvestigator(next, TRISH, 'dexter')
    expect(canPlayNext(ready)).toBe(true)
    expect(startScenario(ready, 3).investigators).toHaveLength(2)
  })

  it('an investigator already used in the campaign cannot return', () => {
    const out = insane(start, [JOE])
    expect(replacementOptions(out)).not.toContain('trish')
    expect(replacementOptions(out)).not.toContain('joe')
    expect(() => replaceInvestigator(out, JOE, 'trish')).toThrow()
    expect(() => replaceInvestigator(out, TRISH, 'daniela')).toThrow()
    const next = replaceInvestigator(out, JOE, 'daniela')
    expect(() => replaceInvestigator(next, JOE, 'dexter')).toThrow()
  })

  it('the campaign is lost when no unused investigator remains', () => {
    let campaign = newCampaign('the-path-to-carcosa', ['joe'], 'standard')
    for (;;) {
      const [leaving] = campaign.investigators.slice(-1)
      campaign = insane(campaign, [leaving!.id])
      const [key] = replacementOptions(campaign)
      if (!key) break
      expect(campaignLost(campaign)).toBe(false)
      campaign = replaceInvestigator(campaign, leaving!.id, key)
    }
    expect(campaign.investigators.length).toBeGreaterThan(4)
    expect(campaignLost(campaign)).toBe(true)
  })
})
