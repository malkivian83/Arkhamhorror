// RR: Weaknesses, Permanent. The weaknesses in play and what they changed survive a saved session.
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { dispatch } from '@lcg/engine'
import { throughSetup } from '@lcg/engine/testing'
import { decodeSession, session } from './session'
import { markOf } from './undo'

it('keeps the reversed tarot card, sealed tokens and replaced weaknesses after loading', () => {
  const campaign = newCampaign('night-of-the-zealot', ['tony'], 'standard')
  campaign.investigators[0]!.deck.push('54014')
  const initial = throughSetup(startScenario(campaign, 7, true))
  const id = initial.investigators[0]!.id
  const card = Object.values(initial.assets).find((a) => a.code === '54014')!
  expect(card.abilityState).toMatchObject({ reversed: true })
  const played = dispatch(
    {
      ...initial,
      pending: null,
      queue: [],
      interactive: true,
      assets: {
        ...initial.assets,
        [card.id]: { ...card, abilityState: { tarot: 'death', reversed: true } },
      },
      investigators: initial.investigators.map((i) => ({
        ...i,
        resources: 0,
        deck: ['07040', '53013', '10135', ...i.deck],
      })),
    },
    { type: 'DrawCards', investigator: id, amount: 1 },
    { type: 'DrawCards', investigator: id, amount: 1 },
    { type: 'DrawCards', investigator: id, amount: 1 },
  )
  expect(played.pending).not.toBeNull()
  const loaded = decodeSession(
    JSON.stringify(session(played, { base: played, inputs: [], marks: [markOf(played)] }, null)),
  ).state!
  const damned = Object.values(loaded.assets).find((a) => a.code === '54014')!
  expect(damned.abilityState).toEqual({ tarot: 'death', reversed: true })
  expect(loaded.replacedWeaknesses).toEqual([{ investigator: id, from: '53013', to: '53014' }])
  expect(loaded.chaosBag).not.toContain('elderSign')
  expect(loaded.pending).toEqual(played.pending)
})
