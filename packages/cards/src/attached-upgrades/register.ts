import {
  playerCardDef,
  assetTraits,
  registerPlayerCard,
  type Asset,
  type GameState,
  type Message,
  type PlayerCardBehavior,
} from '@lcg/engine'
import { ask } from '../dunwich-pilot/effects'

interface UpgradeOptions {
  behavior?: Pick<
    PlayerCardBehavior,
    | 'attachedVitals'
    | 'attachedResolvingSkills'
    | 'attachedAttackSkill'
    | 'attachedAttackDamage'
    | 'attachedSparesOthers'
    | 'afterHostUpgraded'
    | 'afterHostAction'
    | 'afterHostUsesByEvent'
    | 'attachedMonsterDamage'
    | 'attachedAbilities'
    | 'attachedSlotReduction'
    | 'afterHostDiscarded'
    | 'afterHostExhausted'
    | 'effect'
    | 'attachedFlexibleSlots'
    | 'attachedExtraSlots'
    | 'attachedTraits'
    | 'attachedTestOptions'
    | 'attachedReactions'
    | 'attachedOnlyDistant'
    | 'supportsAttacks'
  >
  /** Host controlled by any investigator at your location instead of by you. */
  atLocation?: boolean
  limitPerAsset?: boolean
  /** Ammo placed on the host after attaching. */
  ammo?: number
  anyTiming?: boolean
  /** Further restriction on the host (Telescopic Sight: two hand slots). */
  hosts?: (asset: Asset) => boolean
}

export function registerUpgrade(
  code: string,
  traits: string | string[],
  options: UpgradeOptions = {},
) {
  const allowed = [traits].flat()
  const hostTrait = (asset: Parameters<typeof assetTraits>[0]) =>
    allowed.find((t) => assetTraits(asset).includes(t))
  const { atLocation = false, limitPerAsset = false, ammo = 0 } = options
  const targets = (s: GameState, by: string) => {
    const here = s.investigators.find((i) => i.id === by)?.location ?? null
    return Object.values(s.assets).filter((a) => {
      const controller = s.investigators.find((i) => i.id === a.owner)
      return (
        controller &&
        (atLocation
          ? !controller.eliminated && here !== null && controller.location === here
          : a.owner === by) &&
        !(limitPerAsset && a.upgrades?.some((u) => u.code === code)) &&
        hostTrait(a) !== undefined &&
        (options.hosts?.(a) ?? true)
      )
    })
  }
  registerPlayerCard({
    code,
    ...(options.behavior ?? {}),
    // RR: Fast, Play Restrictions, Attach To. By default the host must be controlled by you.
    canPlay: (s, by) => (options.anyTiming || s.activeTurn === by) && targets(s, by).length > 0,
    play: (s, by) =>
      ask(
        by,
        targets(s, by).map((a) => ({
          label: 'choice.attachUpgrade',
          params: { card: playerCardDef(a.code)!.name },
          target: { type: 'asset', id: a.id },
          then: [
            {
              type: 'AttachEventToAsset',
              asset: a.id,
              investigator: by,
              code,
              trait: hostTrait(a)!,
              ...(atLocation ? { atLocation } : {}),
              ...(limitPerAsset ? { limitPerAsset } : {}),
            },
            // RR: Uses. Tokens of another type would not be spendable by the host.
            ...(ammo && playerCardDef(a.code)?.uses?.type === 'ammo'
              ? [{ type: 'AddUses', asset: a.id, amount: ammo } as Message]
              : []),
          ],
        })),
      ),
  })
}
