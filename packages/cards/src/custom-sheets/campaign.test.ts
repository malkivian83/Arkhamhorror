// RR Customizable, FAQ: recorded choices, copies, prices, imports and records of the games.
import { describe, expect, it } from 'vitest'
import { playerCardDef, type GameState } from '@lcg/engine'
import { throughSetup } from '@lcg/engine/testing'
import {
  cardPool,
  customize,
  deckFromArkhamDb,
  finishScenario,
  isStandard,
  newCampaign,
  purchase,
  purchaseOptions,
  startScenario,
  validateDeck,
  type Campaign,
} from '../index'
import approvals from './approvals.json'

const SEEKER = 'rex',
  MYSTIC = 'agnes'
const between = (key: string, xp = 20): Campaign => {
  const c = newCampaign('night-of-the-zealot', [key], 'standard', 3)
  const [m] = c.investigators
  return {
    ...c,
    scenarioIndex: 1,
    log: {
      ...c.log,
      investigators: { [m!.id]: { ...c.log.investigators[m!.id]!, xp } },
    },
  }
}
const who = (c: Campaign) => c.investigators[0]!
const xp = (c: Campaign) => c.log.investigators[who(c).id]!.xp
const out = (c: Campaign, n = 1) => who(c).deck.filter(isStandard).slice(0, n)

describe('sheets between scenarios', () => {
  it('a card that records something is bought with that choice and pays the usual price', () => {
    const c = between(SEEKER)
    const id = who(c).id
    expect(() => customize(c, id, '09042', {}, { copies: 1, remove: out(c) })).toThrow()
    expect(() =>
      customize(c, id, '09042', { 'card:Nothing': 0 }, { copies: 1, remove: out(c) }),
    ).toThrow()
    const bought = customize(
      c,
      id,
      '09042',
      { 'card:Medical Texts': 0 },
      { copies: 1, remove: out(c) },
    )
    expect(who(bought).customizations).toEqual({ '09042': { 'card:Medical Texts': 0 } })
    expect(xp(c) - xp(bought)).toBe(1)
    // The recorded name never changes; Endless Inkwell asks for two more.
    expect(() =>
      customize(bought, id, '09042', { livingQuill: 1, 'card:Shrivelling': 0 }),
    ).toThrow()
    expect(() =>
      customize(bought, id, '09042', { endlessInkwell: 2, 'card:Medical Texts': 0 }),
    ).toThrow()
    const inked = customize(bought, id, '09042', {
      endlessInkwell: 2,
      'card:Medical Texts': 0,
      'card:Old Book of Lore': 0,
      'card:Shrivelling': 0,
    })
    expect(xp(bought) - xp(inked)).toBe(2)
  })
  it('three copies need the option that allows them', () => {
    const c = between(MYSTIC)
    const id = who(c).id
    expect(() =>
      customize(c, id, '09081', { betray: 1 }, { copies: 3, remove: out(c, 3) }),
    ).toThrow()
    const spoken = customize(c, id, '09081', { thriceSpoken: 3 }, { copies: 3, remove: out(c, 3) })
    expect(who(spoken).deck.filter((x) => x === '09081')).toHaveLength(3)
    const deck = { id, name: id, investigator: '01004', cards: who(spoken).deck }
    expect(
      validateDeck({ ...deck, customizations: { '09081': { thriceSpoken: 3 } } }, false).problems,
    ).toEqual([])
    expect(
      validateDeck({ ...deck, customizations: { '09081': { thriceSpoken: 2 } } }, false).problems,
    ).not.toEqual([])
  })
  it('the sheet reaches the game and changes the card there', () => {
    const c = between(MYSTIC)
    const id = who(c).id
    const next = customize(
      c,
      id,
      '09079',
      { imbuedInk: 2, 'skill:willpower': 0 },
      { copies: 1, remove: out(c) },
    )
    const s = startScenario(next, 3, false)
    expect(s.investigators[0]!.customizations).toEqual(who(next).customizations)
  })
})

describe('the end of a game', () => {
  const finished = (change: (s: GameState) => GameState) => {
    const c = between(SEEKER)
    const sheeted = customize(
      c,
      who(c).id,
      '09042',
      { 'card:Medical Texts': 0 },
      { copies: 1, remove: out(c) },
    )
    const s = throughSetup(startScenario(sheeted, 1, false))
    return {
      campaign: sheeted,
      result: finishScenario(sheeted, {
        ...change(s),
        pending: null,
        queue: [],
        outcome: { type: 'resolution', resolution: 1 },
      }),
    }
  }
  it('keeps the checkbox marked by the quill', () => {
    const { result, campaign } = finished((s) => ({
      ...s,
      investigators: s.investigators.map((i) => ({
        ...i,
        customizations: { '09042': { 'card:Medical Texts': 0, livingQuill: 1 } },
        markedSheets: ['09042'],
      })),
    }))
    expect(who(result).customizations!['09042']).toEqual({
      'card:Medical Texts': 0,
      livingQuill: 1,
    })
    expect(who(campaign).customizations!['09042']).toEqual({ 'card:Medical Texts': 0 })
  })
  it('discounts the next upgrade of the attached asset once', () => {
    const base = finished((s) => s).result
    const id = who(base).id
    const own = purchaseOptions(base, id).find((o) => o.replaces && o.cost > 1)!
    expect(own).toBeDefined()
    const { result } = finished((s) => ({
      ...s,
      campaignLog: {
        ...s.campaignLog!,
        values: { ...s.campaignLog!.values, ['ravenQuill:' + id]: own.replaces! },
      },
    }))
    const rich = {
      ...result,
      log: {
        ...result.log,
        investigators: { [id]: { ...result.log.investigators[id]!, xp: 20 } },
      },
    }
    const cheaper = purchaseOptions(rich, id).find(
      (o) => o.code === own.code && o.replaces === own.replaces,
    )!
    expect(cheaper.cost).toBe(own.cost - 1)
    const after = purchase(rich, id, own.code, { upgrade: true })
    expect(xp(after)).toBe(20 - cheaper.cost)
    expect(who(after).planning?.quill ?? []).toEqual([])
  })
})

describe('ArkhamDB lists', () => {
  const list = (code: string, copies: number, value: string) => {
    const buyer = { '09042': '02002', '09079': '01004', '09080': '01004', '09081': '01004' }[code]!
    const cards = cardPool(buyer)
      .filter((c) => c.code !== code && !c.xp && !c.customizable)
      .slice(0, 5)
    return deckFromArkhamDb(
      {
        name: 'Test',
        investigator_code: buyer,
        slots: { [code]: copies, ...Object.fromEntries(cards.map((c) => [c.code, 1])) },
        meta: JSON.stringify({ ['cus_' + code]: value }),
      } as never,
      'test',
    ).deck.customizations![code]
  }
  it('reads the choices recorded there', () => {
    expect(list('09042', 1, '0|0|01035,4|2|01060^01031')).toEqual({
      'card:Medical Texts': 0,
      endlessInkwell: 2,
      'card:Shrivelling': 0,
      'card:Old Book of Lore': 0,
    })
    expect(list('09079', 1, '0|0|willpower,3|2')).toEqual({ 'skill:willpower': 0, imbuedInk: 2 })
    expect(list('09080', 1, '5|2|1')).toEqual({ dominance: 2, 'slot:arcane': 0 })
    expect(list('09081', 3, '7|3')).toEqual({ thriceSpoken: 3 })
    expect(() => list('09079', 1, '0|0|luck')).toThrow()
  })
})

it('every sheet has at most the ten checkboxes a card can use, and matches its card', () => {
  for (const { code } of approvals.cards) {
    const boxes = Object.values(playerCardDef(code)!.customizable!).reduce((a, b) => a + b, 0)
    expect(boxes, code).toBeGreaterThanOrEqual(10)
  }
})
