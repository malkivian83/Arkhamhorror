// RR: Fast, Fight, Aloof, Retaliate, Attach To, Uses, Lasting Effects, Play Restrictions.
import {
  engagedEnemies,
  getInvestigator,
  movementConnections,
  playerCardBehavior,
  playerCardDef,
  registerPlayerCard,
  type Enemy,
  type GameState,
  type Message,
} from '@lcg/engine'
import {
  ask,
  cardName,
  event,
  mayParticipate,
  registerAdvancedCard,
} from '../advanced-tests/common'
import { registerUpgrade } from '../attached-upgrades/register'
import {
  afterEntry,
  card,
  entered,
  isAsset,
  playable,
  playFrom,
  skip,
  unique,
} from '../borrowed-plays/common'
import { handSlots, hasTrait } from './common'

const elite = (e: Enemy) => !!e.traits?.includes('Elite')
/** Enemies at the investigator's location and at those connected to it. */
const near = (s: GameState, by: string, distant: (e: Enemy) => boolean = () => true) => {
  const here = getInvestigator(s, by).location
  if (here === null) return []
  const connected = movementConnections(s, here)
  return Object.values(s.enemies)
    .filter(
      (e) =>
        !e.global &&
        (e.location === here || (e.location && connected.includes(e.location) && distant(e))),
    )
    .map((e) => e.id)
}

const MARKSMANSHIP = '04104'
registerAdvancedCard({
  code: MARKSMANSHIP,
  // Only as part of activating a Fight ability.
  canPlay: () => false,
  supportsAttacks: (s, by, asset, index) =>
    index !== undefined || !hasTrait(asset, 'Firearm', 'Ranged') || !mayParticipate(s, by)
      ? null
      : {
          enemies: near(s, by),
          before: [
            {
              type: 'PlayCard',
              investigator: by,
              code: MARKSMANSHIP,
              effect: [
                {
                  type: 'SupportAttack',
                  investigator: by,
                  asset: asset.id,
                  ignoreRetaliate: true,
                  damageUnlessEngaged: 1,
                },
              ],
            },
          ],
        },
})

const SIGHT = '05230'
registerUpgrade(SIGHT, 'Firearm', {
  hosts: (a) => handSlots(a.code) >= 2,
  behavior: {
    attachedOnlyDistant: true,
    supportsAttacks: (s, by, asset, index) =>
      index === undefined ||
      asset.upgrades?.[index]?.exhausted ||
      engagedEnemies(s, by).length > 0 ||
      !mayParticipate(s, by)
        ? null
        : {
            enemies: near(s, by, (e) => !elite(e)),
            before: [
              { type: 'ExhaustUpgrade', asset: asset.id, index },
              {
                type: 'SupportAttack',
                investigator: by,
                asset: asset.id,
                ignoreRetaliate: true,
              },
            ],
          },
  },
})

const CHAMBER = '09029'
registerAdvancedCard({
  code: CHAMBER,
  observesEmptied: true,
  handReactions: (s, t, by) => {
    if (t.type !== 'assetEmptied' || t.investigator !== by) return []
    const asset = s.assets[t.asset]
    return asset &&
      asset.owner === by &&
      asset.uses === 0 &&
      hasTrait(asset, 'Firearm') &&
      playerCardDef(asset.code)?.uses?.type === 'ammo'
      ? event(CHAMBER, by, [
          { type: 'AddUses', asset: asset.id, amount: 1 },
          { type: 'PrimeNextFight', asset: asset.id, amount: 3 },
          { type: 'AtEndOfRound', then: [{ type: 'ClearNextFight', asset: asset.id }] },
        ])
      : []
  },
})

const PRIMED = '11023'
const DISCOUNT = { discount: 2 }
const firearms = (s: GameState, by: string) =>
  unique(getInvestigator(s, by).hand).filter(
    (code) => isAsset(code, 'Firearm') && playable(s, by, code, DISCOUNT),
  )
/** The effect of an Upgrade event already aimed at that asset, if it can be attached to it. */
const attaching = (s: GameState, by: string, code: string, asset: string): Message[] | null => {
  for (const m of playerCardBehavior(code)?.play?.(s, by) ?? [])
    if (m.type === 'Ask') {
      const choice = m.question.choices.find(
        (c) => c.target?.type === 'asset' && c.target.id === asset,
      )
      if (choice) return choice.then
    }
  return null
}
registerPlayerCard({
  code: PRIMED,
  canPlay: (s, by) =>
    s.activeTurn === by &&
    (getInvestigator(s, by).actionsTaken ?? 0) === 0 &&
    firearms(s, by).length > 0,
  play: (s, by) =>
    ask(
      by,
      firearms(s, by).map((code) =>
        card('choice.card', code, [
          playFrom(by, code, by, 'hand', [afterEntry(s, PRIMED, by, 'upgrade', code)], DISCOUNT),
        ]),
      ),
    ),
  effect: (s, by, step, d) => {
    const asset = step === 'upgrade' ? entered(s, by, d) : undefined
    if (!asset) return []
    const upgrades = unique(getInvestigator(s, by).hand).filter((code) => {
      const def = playerCardDef(code)
      return def?.type === 'event' && def.traits.includes('Upgrade') && playable(s, by, code)
    })
    return upgrades.length
      ? ask(
          by,
          [
            ...upgrades.map((code) => {
              const effect = attaching(s, by, code, asset.id)
              return {
                label: effect ? 'choice.playUpgradeOn' : 'choice.playTheirCard',
                params: { card: cardName(code), asset: cardName(asset.code) },
                then: [
                  {
                    type: 'PlayCard' as const,
                    investigator: by,
                    code,
                    from: 'hand' as const,
                    byEffect: true,
                    ...(effect ? { effect } : {}),
                  },
                ],
              }
            }),
            skip,
          ],
          true,
        )
      : []
  },
})
