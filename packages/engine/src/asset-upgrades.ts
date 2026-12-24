import { assetBehavior, playerCardBehavior, type AssetUpgrade } from './content'
import { assetDef, ownAssetDef } from './customizations'
import { eventsToDeckBottom } from './state'
import type {
  Asset,
  Choice,
  GameState,
  InvestigatorId,
  Message,
  SkillTest,
  SlotType,
} from './types'

export function assetTraits(asset: Asset): string[] {
  return [
    ...new Set([
      ...(assetDef(asset)?.traits ?? []),
      ...(asset.upgrades ?? []).flatMap((u) => playerCardBehavior(u.code)?.attachedTraits ?? []),
    ]),
  ]
}

// RR: Attach To, Modifiers. A dash cannot gain a health/sanity value.
export function assetVitals(asset: Asset, state?: GameState): { health?: number; sanity?: number } {
  const def = ownAssetDef(asset)
  if (playerCardBehavior(asset.code)?.unlimitedVitals) return { health: Infinity, sanity: Infinity }
  const bonus = (stat: 'health' | 'sanity') =>
    (state
      ? Object.values(state.assets)
          .filter((a) => a.owner === asset.owner)
          .reduce((n, a) => n + (assetBehavior(state, a)?.controlledAssetVitals?.[stat] ?? 0), 0)
      : 0) +
    (asset.upgrades ?? []).reduce(
      (n, u) => n + (playerCardBehavior(u.code)?.attachedVitals?.[stat] ?? 0),
      0,
    )
  return {
    ...(def?.health !== undefined ? { health: Math.max(0, def.health + bonus('health')) } : {}),
    ...(def?.sanity !== undefined ? { sanity: Math.max(0, def.sanity + bonus('sanity')) } : {}),
  }
}

const upgradeValue = (
  value: number | ((u: AssetUpgrade) => number) | undefined,
  u: AssetUpgrade,
): number => (typeof value === 'function' ? value(u) : (value ?? 0))

export function resolvingSkillBonus(state: GameState, investigator: string): number {
  // Multiple active abilities on the same asset do not multiply a constant effect.
  return [...new Set(state.resolvingAssets ?? [])].reduce((sum, id) => {
    const asset = state.assets[id]
    if (!asset || asset.owner !== investigator) return sum
    return (
      sum +
      (asset.upgrades ?? []).reduce(
        (n, u) => n + upgradeValue(playerCardBehavior(u.code)?.attachedResolvingSkills, u),
        0,
      )
    )
  }, 0)
}

function attacking(state: GameState, test: SkillTest): Asset | undefined {
  const asset = test.kind.type === 'fight' && test.source ? state.assets[test.source] : undefined
  return asset?.owner === test.investigator ? asset : undefined
}

const upgradeSum = (asset: Asset | undefined, value: (code: string) => number | undefined) =>
  (asset?.upgrades ?? []).reduce((n, u) => n + (value(u.code) ?? 0), 0)

// RR: Fight. Applies while attacking with the host asset, not to other attacks.
export function attachedAttackSkillBonus(state: GameState, test: SkillTest): number {
  // Custom Ammunition / Iron Sights modify combat, not a substituted skill.
  if (test.skill !== 'combat') return 0
  const host = attacking(state, test)
  return (
    (host?.upgrades ?? []).reduce(
      (n, u) => n + upgradeValue(playerCardBehavior(u.code)?.attachedAttackSkill, u),
      0,
    ) + (host?.nextFightBonus ?? 0)
  )
}

// The bonus needs a successful attack on a Monster; redirected fail damage gets none.
export function attachedAttackDamageBonus(state: GameState, test: SkillTest): number {
  if (test.kind.type !== 'fight' || !test.succeeded) return 0
  const enemy = state.enemies[test.kind.enemy]
  const host = attacking(state, test)
  const any = (host?.upgrades ?? []).reduce(
    (n, u) => n + (playerCardBehavior(u.code)?.attachedAttackDamage?.(state, test, u) ?? 0),
    0,
  )
  if (!enemy?.traits?.includes('Monster')) return any
  return any + upgradeSum(host, (c) => playerCardBehavior(c)?.attachedMonsterDamage)
}

/** Tinker: hand slots are reduced first, then accessory slots. */
export function assetSlots(asset: Asset, state?: GameState): SlotType[] {
  const parent = state && asset.attachedTo ? state.assets[asset.attachedTo] : undefined
  const free = state && parent ? assetBehavior(state, parent)?.attachmentSlots : undefined
  if (free === 'all') return []
  if (asset.upgrades?.some((u) => playerCardBehavior(u.code)?.attachedSlotless?.(u))) return []
  const slots = [
    ...(ownAssetDef(asset)?.slots ?? []),
    ...(asset.upgrades ?? []).flatMap((u) => playerCardBehavior(u.code)?.attachedExtraSlots ?? []),
  ].filter((slot) => free !== 'hand' || slot !== 'hand')
  let reduce = upgradeSum(asset, (c) => playerCardBehavior(c)?.attachedSlotReduction)
  for (const type of ['hand', 'accessory'] as const) {
    while (reduce > 0 && slots.includes(type)) {
      slots.splice(slots.lastIndexOf(type), 1)
      reduce--
    }
  }
  return slots
}

const discarded = (before: GameState, after: GameState, asset: Asset) => {
  const owner = asset.originalOwner ?? asset.owner
  const pile = (s: GameState) =>
    s.investigators.find((i) => i.id === owner)?.discard.filter((c) => c === asset.code).length ?? 0
  return pile(after) > pile(before)
}

// Optional reactions of attachments, asked right after the message that caused them.
function reaction(investigator: InvestigatorId, choice: Choice): Message {
  return {
    type: 'Ask',
    investigator,
    question: {
      kind: 'chooseOne',
      prompt: 'prompt.reaction',
      alwaysAsk: true,
      choices: [choice, { label: 'choice.skip', then: [] }],
    },
  }
}

const active = (state: GameState, id: InvestigatorId) =>
  state.investigators.some((i) => i.id === id && !i.eliminated)

// RR: Leaves Play. Covers discard, return to hand, elimination and scenario effects.
export function discardOrphanedUpgrades(before: GameState, after: GameState): GameState {
  let next = after
  const asks: Message[] = []
  for (const asset of Object.values(before.assets)) {
    const current = after.assets[asset.id]
    if (current) {
      if (before.assets !== after.assets || before.treacheries !== after.treacheries) {
        const old = assetVitals(asset, before),
          now = assetVitals(current, after)
        const defeated =
          (now.health !== undefined &&
            old.health !== undefined &&
            now.health < old.health &&
            current.damage >= now.health) ||
          (now.sanity !== undefined &&
            old.sanity !== undefined &&
            now.sanity < old.sanity &&
            current.horror >= now.sanity)
        if (defeated)
          asks.push(
            { type: 'DiscardAsset', asset: current.id, defeated: true },
            { type: 'Forced', trigger: { type: 'assetDefeated', asset: current } },
          )
      }

      // RR: Reactions. "After attached asset exhausts" (Fine Tuning).
      if (asset.exhausted || !current.exhausted) continue
      ;(current.upgrades ?? []).forEach((upgrade, index) => {
        const choice = playerCardBehavior(upgrade.code)?.afterHostExhausted?.(after, current, index)
        if (choice && !upgrade.exhausted && active(after, upgrade.owner))
          asks.push(reaction(upgrade.owner, choice))
      })
      continue
    }
    for (const upgrade of asset.upgrades ?? []) {
      // Wendy's Amulet: events discarded from play go to the bottom of the deck.
      const toBottom = eventsToDeckBottom(next, upgrade.owner)
      next = {
        ...next,
        investigators: next.investigators.map((i) =>
          i.id === upgrade.owner && !i.eliminated
            ? toBottom
              ? { ...i, deck: [...i.deck, upgrade.code] }
              : { ...i, discard: [...i.discard, upgrade.code] }
            : i,
        ),
      }
    }
    // Leaves-play reactions see the attachments as they were (Well-Maintained).
    if (!discarded(before, after, asset)) continue
    for (const upgrade of asset.upgrades ?? []) {
      const choice = playerCardBehavior(upgrade.code)?.afterHostDiscarded?.(after, asset, upgrade)
      if (choice && active(after, upgrade.owner)) asks.push(reaction(upgrade.owner, choice))
    }
  }
  return asks.length ? { ...next, queue: [...asks, ...next.queue] } : next
}
