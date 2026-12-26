// RR: Ignore, Cancel, Instead, Damage and Horror, Heal, Treachery Cards, Drawing Cards, Attach To.
import { damageHealingBlocked } from './actions'
import {
  allPlayerCardDefs,
  assetBehavior,
  playerCardBehavior,
  playerCardDef,
  scenarioBehavior,
  treacheryBehavior,
  type PlayerCardBehavior,
} from './content'
import { resolvingCopy } from './event-copy-source'
import { eventDiscardIndex, eventMovementBlocked } from './resolving-events'
import { getInvestigator, losesNextTurnActions, newId, push, updateInvestigator } from './state'
import type {
  Asset,
  Choice,
  DamageDealt,
  GameState,
  HealTarget,
  InvestigatorId,
  Message,
} from './types'

type Of<T extends Message['type']> = Extract<Message, { type: T }>

/** Whether this source (card name or code) is an encounter card: an enemy or a treachery. */
export function encounterSource(s: GameState, source: string | undefined): boolean {
  if (!source) return false
  const is = (c: { name: string; code: string }) => c.name === source || c.code === source
  return (
    Object.values(s.treacheries).some(is) ||
    Object.values(s.enemies).some(is) ||
    [...s.encounterDeck, ...s.encounterDiscard].some((c) => c.kind !== 'location' && is(c)) ||
    allPlayerCardDefs().some((c) => (c.type === 'treachery' || c.type === 'enemy') && is(c))
  )
}

const holds = (s: GameState, by: InvestigatorId, key: keyof PlayerCardBehavior): boolean =>
  getInvestigator(s, by).hand.some((c) => {
    const b = playerCardBehavior(c)
    return !!b?.[key] || !!b?.copyEvents?.(s, by).some((as) => playerCardBehavior(as)?.[key])
  })
const anyHolds = (s: GameState, key: keyof PlayerCardBehavior): boolean =>
  s.investigators.some((i) => !i.eliminated && holds(s, i.id, key))

// ------------------------------------------------------------------- Losses (Deny Existence)

/** What this message would make its investigator lose, if anything. */
function loss(
  s: GameState,
  m: Message,
):
  | { investigator: InvestigatorId; aspect: 'cards' | 'resources' | 'actions'; amount: number }
  | undefined {
  const lose = (
    investigator: InvestigatorId,
    aspect: 'cards' | 'resources' | 'actions',
    amount: number,
  ) => (amount > 0 ? { investigator, aspect, amount } : undefined)
  const own = 'investigator' in m && typeof m.investigator === 'string' ? m.investigator : undefined
  const i = own === undefined ? undefined : s.investigators.find((x) => x.id === own)
  if (!i || i.eliminated) return undefined
  const chosen = i.hand.filter((c) => !playerCardDef(c)?.weakness).length
  switch (m.type) {
    case 'LoseResources':
      return lose(i.id, 'resources', Math.min(i.resources, m.amount))
    case 'LoseActions':
      return lose(
        i.id,
        'actions',
        losesNextTurnActions(s, i.id) ? m.amount : Math.min(i.actionsRemaining, m.amount),
      )
    case 'LoseNextTurnActions':
      return lose(i.id, 'actions', m.amount)
    case 'ChooseDiscardFromHand':
      return m.discarded ? undefined : lose(i.id, 'cards', Math.min(chosen, m.amount))
    case 'DiscardRandomFromHand':
      return m.discarded
        ? undefined
        : lose(i.id, 'cards', Math.min(m.nonWeaknessOnly ? chosen : i.hand.length, m.amount))
    case 'DiscardFromHand':
      return m.deferHandReaction || !i.hand.includes(m.card) ? undefined : lose(i.id, 'cards', 1)
    case 'DiscardCardsOfType': {
      const n = i.hand.filter((c) => {
        const d = playerCardDef(c)
        return (
          d?.type === m.cardType &&
          (!m.trait || d.traits.includes(m.trait)) &&
          (!d.weakness || !!m.includeWeaknesses)
        )
      }).length
      return lose(i.id, 'cards', m.all ? n : Math.min(1, n))
    }
    default:
      return undefined
  }
}

// --------------------------------------------------------------------------------- Healing

const sameTarget = (a: HealTarget, b: HealTarget) => a.type === b.type && a.id === b.id

/** Whether healing beyond the damage or horror on an investigator still counts for `healer`. */
export const overheals = (s: GameState, healer: InvestigatorId | undefined): Asset | undefined =>
  healer === undefined
    ? undefined
    : Object.values(s.assets).find(
        (a) => a.owner === healer && assetBehavior(s, a)?.storesExcessHealing,
      )

/** Whether `healer` could heal this kind from the investigator (Soul Sanctification included). */
export const healableBy = (
  s: GameState,
  healer: InvestigatorId,
  target: { damage: number; horror: number },
  kind: 'damage' | 'horror',
): boolean => target[kind] > 0 || !!overheals(s, healer)

/** RR: "your card effects" are those of the cards you control, investigator card included. */
const isPlayerSource = (s: GameState, source: string | undefined): boolean =>
  !!source &&
  (s.investigators.some((i) => i.name === source || i.id === source) ||
    allPlayerCardDefs().some(
      (c) =>
        c.type !== 'treachery' && c.type !== 'enemy' && (c.name === source || c.code === source),
    ))

function healing(s: GameState, m: Of<'Heal'> | Of<'HealAsset'> | Of<'HealEnemy'>) {
  const target: HealTarget =
    m.type === 'Heal'
      ? { type: 'investigator', id: m.investigator }
      : m.type === 'HealAsset'
        ? { type: 'asset', id: m.asset }
        : { type: 'enemy', id: m.enemy }
  const healer = (m.type === 'HealEnemy' ? undefined : m.healer) ?? m.effectController
  const by = healer ?? (m.type === 'Heal' ? m.investigator : undefined)
  const on =
    m.type === 'Heal'
      ? s.investigators.find((i) => i.id === m.investigator && !i.eliminated)
      : m.type === 'HealAsset'
        ? s.assets[m.asset]
        : s.enemies[m.enemy] && { damage: s.enemies[m.enemy]!.damageTaken, horror: 0 }
  const over = m.type === 'Heal' && !!overheals(s, by)
  const wanted =
    m.type === 'HealEnemy'
      ? { damage: m.amount, horror: 0 }
      : { damage: m.damage, horror: m.horror }
  return {
    target,
    healer: by,
    damage:
      !!on &&
      wanted.damage > 0 &&
      (on.damage > 0 || over) &&
      !(by !== undefined && damageHealingBlocked(s, by)),
    horror: !!on && wanted.horror > 0 && (on.horror > 0 || over),
  }
}

const boosted = <M extends Of<'Heal'> | Of<'HealAsset'> | Of<'HealEnemy'>>(
  m: M,
  damage: number,
  horror: number,
): Message =>
  m.type === 'HealEnemy'
    ? { ...m, amount: m.amount + damage }
    : { ...m, damage: m.damage + damage, horror: m.horror + horror }

const without = (s: GameState, target: HealTarget, key: 'heal' | 'damage'): GameState => ({
  ...s,
  studiedCards: (s.studiedCards ?? [])
    .map((x) => (sameTarget(x.target, target) ? { ...x, [key]: 0 } : x))
    .filter((x) => x.heal > 0 || x.damage > 0),
})
/** Bonus waiting for the next time this card is healed or dealt damage this round. */
const studied = (s: GameState, target: HealTarget, key: 'heal' | 'damage'): number =>
  s.studiedCards?.find((x) => x.round === s.round && sameTarget(x.target, target))?.[key] ?? 0

// ------------------------------------------------------------------------------ Windows

/** Replacement and interrupt windows opened only while a card in play or hand observes them. */
export function interrupt(s: GameState, m: Message): GameState | undefined {
  switch (m.type) {
    case 'LoseResources':
    case 'LoseActions':
    case 'LoseNextTurnActions':
    case 'ChooseDiscardFromHand':
    case 'DiscardRandomFromHand':
    case 'DiscardFromHand':
    case 'DiscardCardsOfType': {
      if (m.interrupted || m.asPayment || !holds(s, m.investigator, 'observesLosses')) return
      const would = loss(s, m)
      if (!would || !encounterSource(s, m.effectSource)) return
      return push(
        s,
        { type: 'Forced', trigger: { type: 'whenWouldLose', ...would } },
        { ...m, interrupted: true },
      )
    }
    case 'TakeDamage': {
      if (m.damageWindowResolved || m.assignmentPart || m.damage <= 0) return
      const target: HealTarget = { type: 'investigator', id: m.investigator }
      const extra = studied(s, target, 'damage')
      return extra
        ? push(without(s, target, 'damage'), { ...m, damage: m.damage + extra })
        : undefined
    }
    case 'DamageAsset': {
      if (m.damage > 0) {
        const target: HealTarget = { type: 'asset', id: m.asset }
        const extra = studied(s, target, 'damage')
        if (extra) return push(without(s, target, 'damage'), { ...m, damage: m.damage + extra })
      }
      return m.deferDefeat ? undefined : shieldStep(s, m)
    }
    case 'Heal':
    case 'HealAsset':
    case 'HealEnemy': {
      if (m.interrupted) return
      const h = healing(s, m)
      if (!h.damage && !h.horror) return
      const extra = studied(s, h.target, 'heal')
      if (extra) {
        const next = without(s, h.target, 'heal')
        if (!h.damage) return push(next, boosted(m, 0, extra))
        if (!h.horror || h.healer === undefined) return push(next, boosted(m, extra, 0))
        return push(next, {
          type: 'Ask',
          investigator: h.healer,
          question: {
            kind: 'chooseOne',
            prompt: 'prompt.extraHealing',
            choices: Array.from({ length: extra + 1 }, (_, n): Choice => ({
              label: 'choice.extraHealing',
              params: { damage: extra - n, horror: n },
              then: [boosted(m, extra - n, n)],
            })),
          },
        })
      }
      if (
        m.type !== 'Heal' ||
        !h.damage ||
        h.healer === undefined ||
        !isPlayerSource(s, m.effectSource) ||
        !Object.values(s.assets).some(
          (a) => a.owner === h.healer && assetBehavior(s, a)?.observesHealing,
        )
      )
        return
      return push(
        s,
        {
          type: 'Forced',
          trigger: { type: 'whenHealsDamage', healer: h.healer, investigator: m.investigator },
        },
        { ...m, interrupted: true },
      )
    }
    case 'DiscardTreachery':
    case 'AfterRevelation': {
      const t = s.treacheries[m.treachery]
      if (m.interrupted || !t || !anyHolds(s, 'observesTreacheryDiscard')) return
      if (m.type === 'AfterRevelation' && (t.placement.type !== 'limbo' || t.canceled)) return
      if (
        m.type === 'DiscardTreachery' &&
        ((t.hidden && !m.own) || treacheryBehavior(t.code)?.cannotDiscard)
      )
        return
      const by =
        m.type === 'AfterRevelation'
          ? m.investigator
          : (m.effectController ??
            (t.placement.type === 'threatArea' ? t.placement.investigator : undefined))
      if (by === undefined || getInvestigator(s, by).eliminated) return
      return push(
        s,
        {
          type: 'Forced',
          trigger: { type: 'whenTreacheryDiscarded', investigator: by, treachery: t.id },
        },
        {
          ...m,
          interrupted: true,
          ...(m.type === 'AfterRevelation' && t.keywords.includes('surge')
            ? { surge: t.name }
            : {}),
        },
      )
    }
    case 'DrawCards': {
      if (
        m.interrupted ||
        m.fromPile ||
        m.amount <= 0 ||
        s.phase === 'setup' ||
        !getInvestigator(s, m.investigator).deck.length ||
        getInvestigator(s, m.investigator).eliminated ||
        scenarioBehavior(s.scenarioId)?.cannotDrawCards?.(s, m.investigator) ||
        !anyHolds(s, 'observesPlayerDraw')
      )
        return
      return push(
        s,
        { type: 'Forced', trigger: { type: 'wouldDrawPlayerCard', investigator: m.investigator } },
        { ...m, interrupted: true },
      )
    }
    default:
      return
  }
}

// ----------------------------------------------------------------- Shields (Spectral Shield)

type Shielded = Of<'TakeDamage'> | Of<'AssignDamage'> | Of<'DamageAsset'>
const shields = (s: GameState) => Object.values(s.assets).filter((a) => a.shieldOf)

/** Damage and horror this effect would leave on the shielded card. */
function pointsOn(m: Shielded, host: NonNullable<Asset['shieldOf']>) {
  if (m.type === 'DamageAsset')
    return host.type === 'asset' && host.id === m.asset
      ? { damage: m.damage, horror: m.horror }
      : { damage: 0, horror: 0 }
  const dealt = (m.dealt ?? []).filter((d) =>
    host.type === 'asset' ? d.asset === host.id : d.investigator === host.id,
  )
  const own =
    m.type === 'TakeDamage' && host.type === 'investigator' && host.id === m.investigator
      ? { damage: m.damage, horror: m.horror }
      : { damage: 0, horror: 0 }
  return {
    damage: own.damage + dealt.reduce((n, d) => n + d.damage, 0),
    horror: own.horror + dealt.reduce((n, d) => n + d.horror, 0),
  }
}

/** Spectral Shield: cancels one point once for the whole effect, before defeats are checked. */
export function shieldStep(s: GameState, m: Shielded): GameState | undefined {
  const done = m.shieldsDone ?? []
  for (const a of shields(s)) {
    const host = a.shieldOf!
    if (done.includes(a.id)) continue
    const p = pointsOn(m, host)
    if (p.damage + p.horror <= 0) continue
    const cancel = (kind: 'damage' | 'horror'): Message[] => {
      const point = { damage: kind === 'damage' ? 1 : 0, horror: kind === 'horror' ? 1 : 0 }
      const shieldsDone = [...done, a.id]
      const less = <T extends { damage: number; horror: number }>(x: T): T => ({
        ...x,
        damage: x.damage - point.damage,
        horror: x.horror - point.horror,
      })
      if (m.type === 'DamageAsset')
        return [
          { type: 'PayShield', asset: a.id },
          { ...less(m), shieldsDone },
        ]
      const at = (m.dealt ?? []).findIndex(
        (d) =>
          d[kind] > 0 && (host.type === 'asset' ? d.asset === host.id : d.investigator === host.id),
      )
      const dealt = (m.dealt ?? [])
        .map((d, n): DamageDealt => (n === at ? less(d) : d))
        .filter((d) => d.damage + d.horror > 0)
      const reduced: Message = {
        ...(at < 0 ? less(m) : m),
        ...(m.dealt ? { dealt } : {}),
        shieldsDone,
      }
      return [
        // Points assigned to an asset are already on it, with its defeat still pending.
        ...(host.type === 'asset'
          ? [
              {
                type: 'DamageAsset' as const,
                asset: host.id,
                damage: -point.damage,
                horror: -point.horror,
                deferDefeat: true,
              },
            ]
          : []),
        { type: 'PayShield', asset: a.id },
        reduced,
      ]
    }
    if (p.damage > 0 && p.horror > 0)
      return push(s, {
        type: 'Ask',
        investigator: a.originalOwner ?? a.owner,
        question: {
          kind: 'chooseOne',
          prompt: 'prompt.shieldCancel',
          choices: (['damage', 'horror'] as const).map((kind) => ({
            label: 'choice.shieldCancel_' + kind,
            params: { card: playerCardDef(a.code)?.name ?? a.code },
            then: cancel(kind),
          })),
        },
      })
    return push(s, ...cancel(p.damage > 0 ? 'damage' : 'horror'))
  }
  return undefined
}

/** A shield leaves play with the card it is attached to. */
export function settleShields(s: GameState): GameState {
  const orphans = shields(s).filter((a) => {
    const host = a.shieldOf!
    return host.type === 'asset'
      ? !s.assets[host.id]
      : (s.investigators.find((i) => i.id === host.id)?.eliminated ?? true)
  })
  const pending = (id: string) => s.queue.some((m) => m.type === 'DiscardAsset' && m.asset === id)
  const discard = orphans
    .filter((a) => !pending(a.id))
    .map((a): Message => ({ type: 'DiscardAsset', asset: a.id, byGameRule: true }))
  return discard.length ? push(s, ...discard) : s
}

// ------------------------------------------------------------------------------ Messages

export function handleInterrupt(s: GameState, m: Message): GameState | undefined {
  switch (m.type) {
    case 'CancelPendingLoss': {
      const at = s.queue.findIndex(
        (q) =>
          q.interrupted &&
          'investigator' in q &&
          q.investigator === m.investigator &&
          loss(s, q) !== undefined,
      )
      return at < 0 ? s : { ...s, queue: s.queue.filter((_, n) => n !== at) }
    }
    case 'AdjustPendingHeal': {
      const at = s.queue.findIndex((q) => q.type === 'Heal' && q.interrupted)
      const q = s.queue[at]
      return q?.type !== 'Heal'
        ? s
        : {
            ...s,
            queue: s.queue.map((x, n) => (n === at ? { ...q, damage: q.damage + m.damage } : x)),
          }
    }
    case 'StudyCard': {
      const old = s.studiedCards?.find((x) => x.round === s.round && sameTarget(x.target, m.target))
      return {
        ...s,
        studiedCards: [
          ...(s.studiedCards ?? []).filter(
            (x) => x.round === s.round && !sameTarget(x.target, m.target),
          ),
          {
            target: m.target,
            round: s.round,
            heal: Math.min(3, (old?.heal ?? 0) + m.heal),
            damage: Math.min(3, (old?.damage ?? 0) + m.damage),
          },
        ],
      }
    }
    case 'PayShield': {
      const a = s.assets[m.asset]
      if (!a) return s
      const owner = a.originalOwner ?? a.owner
      const charged = Object.values(s.assets).filter(
        (x) =>
          x.owner === owner &&
          x.uses > 0 &&
          /^charges?$/.test(playerCardDef(x.code)?.uses?.type ?? ''),
      )
      if (!charged.length) return push(s, { type: 'DiscardAsset', asset: a.id })
      const pay = (x: Asset): Message => ({ type: 'SpendUses', asset: x.id, amount: 1 })
      return charged.length === 1
        ? push(s, pay(charged[0]!))
        : push(s, {
            type: 'Ask',
            investigator: owner,
            question: {
              kind: 'chooseOne',
              prompt: 'prompt.shieldCharge',
              choices: charged.map((x) => ({
                label: 'choice.useCharge',
                params: { card: playerCardDef(x.code)?.name ?? x.code },
                target: { type: 'asset' as const, id: x.id },
                then: [pay(x)],
              })),
            },
          })
    }
    case 'PutEventIntoPlay': {
      const owner = getInvestigator(s, m.investigator)
      const controller = getInvestigator(s, m.controller ?? m.investigator)
      const treachery = m.treachery ? s.treacheries[m.treachery] : undefined
      if (resolvingCopy(s, owner.id, m.code, m.eventCopy)) return s
      if (
        controller.eliminated ||
        (m.treachery && !treachery) ||
        (m.shieldOf?.type === 'asset' && !s.assets[m.shieldOf.id]) ||
        eventMovementBlocked(s, owner.id, m.code, m.eventCopy, m.effectSource)
      )
        return s
      const index = eventDiscardIndex(s, owner.id, m.code, m.eventCopy, m.effectSource)
      if (index < 0) return s
      const [id, next] = newId(s, 'asset-')
      const treacheries = { ...next.treacheries }
      if (treachery) delete treacheries[treachery.id]
      const placed: GameState = {
        ...next,
        treacheries,
        assets: {
          ...next.assets,
          [id]: {
            id,
            code: m.code,
            owner: controller.id,
            ...(controller.id !== owner.id ? { originalOwner: owner.id } : {}),
            exhausted: false,
            damage: 0,
            horror: 0,
            uses: 0,
            ...(m.shieldOf ? { shieldOf: m.shieldOf } : {}),
            ...(treachery ? { attachedTreachery: treachery } : {}),
          },
        },
      }
      return push(
        updateInvestigator(placed, owner.id, (i) => ({
          ...i,
          discard: i.discard.filter((_, n) => n !== index),
        })),
        {
          type: 'Forced',
          trigger: { type: 'afterAssetEntersPlay', investigator: controller.id, asset: id },
        },
      )
    }
    case 'NameCard': {
      const at = s.queue.findIndex((q) =>
        m.deck === 'player'
          ? q.type === 'DrawCards' && q.interrupted && q.investigator === m.investigator
          : q.type === 'DrawEncounterCard' && q.windowResolved && q.investigator === m.investigator,
      )
      const q = s.queue[at]
      if (q?.type !== 'DrawCards' && q?.type !== 'DrawEncounterCard') return s
      return {
        ...s,
        queue: s.queue.map((x, n) =>
          n === at ? { ...q, named: [...(q.named ?? []), m.name] } : x,
        ),
      }
    }
    case 'DiscardNamedEncounter':
      return { ...s, encounterDiscard: [...s.encounterDiscard, m.card] }
    default:
      return undefined
  }
}
