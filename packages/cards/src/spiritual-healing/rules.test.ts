// RR Permanent, Campaign Play and Trauma.
import { it, expect } from 'vitest'
import { newCampaign, purchase, purchaseOptions } from '../campaign'
import { playerCardBehavior } from '@lcg/engine'
import '../index'
const code = '11098'
function campaign(physicalTrauma: number, mentalTrauma: number) {
  const c = newCampaign('night-of-the-zealot', ['daniela'], 'standard'),
    id = c.investigators[0]!.id
  Object.assign(c.log.investigators[id]!, { physicalTrauma, mentalTrauma, xp: 10 })
  return { c, id }
}
it.each(['physical', 'mental'] as const)(
  'heals exactly one %s trauma only on purchase',
  (healTrauma) => {
    const { c, id } = campaign(2, 2)
    expect(playerCardBehavior(code)?.permanent).toEqual({})
    expect(purchaseOptions(c, id).find((o) => o.code === code)).toMatchObject({
      cost: 4,
      needsRemoval: false,
      chooseTrauma: true,
    })
    expect(() => purchase(c, id, code)).toThrow('campaign.healTrauma.choose')
    const next = purchase(c, id, code, { healTrauma })
    expect(next.log.investigators[id]).toMatchObject({
      xp: 6,
      physicalTrauma: healTrauma === 'physical' ? 1 : 2,
      mentalTrauma: healTrauma === 'mental' ? 1 : 2,
    })
    expect(purchaseOptions(next, id).some((o) => o.code === code)).toBe(false)
    expect(c.log.investigators[id]!.xp).toBe(10)
  },
)
it.each([
  [0, 1],
  [1, 0],
  [0, 0],
])('automatically handles %i physical and %i mental without going negative', (p, m) => {
  const { c, id } = campaign(p, m)
  expect(purchase(c, id, code).log.investigators[id]).toMatchObject({
    physicalTrauma: 0,
    mentalTrauma: 0,
  })
  expect(() => purchase(c, id, code, { healTrauma: p ? 'mental' : 'physical' })).toThrow(
    'campaign.healTrauma.choose',
  )
})
