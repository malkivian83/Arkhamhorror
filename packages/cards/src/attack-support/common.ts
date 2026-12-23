// RR: Fight, Activate, Slots, Firearm abilities.
import {
  abilityActionKinds,
  assetTraits,
  playerCardDef,
  type Asset,
  type Choice,
  type Message,
} from '@lcg/engine'

type Use = Extract<Message, { type: 'UseAbility' }>
export const isFight = (o: Choice) => {
  const use = o.then.find((m): m is Use => m.type === 'UseAbility')
  return !!use && abilityActionKinds(use).includes('fight')
}
export const handSlots = (code: string) =>
  (playerCardDef(code)?.slots ?? []).filter((slot) => slot === 'hand').length
export const hasTrait = (a: Asset, ...traits: string[]) =>
  traits.some((t) => assetTraits(a).includes(t))
/** A one-handed (or slotless) Firearm asset, for Robert Castaigne. */
export const sidearm = (code: string) => {
  const def = playerCardDef(code)
  return def?.type === 'asset' && def.traits.includes('Firearm') && handSlots(code) <= 1
}
