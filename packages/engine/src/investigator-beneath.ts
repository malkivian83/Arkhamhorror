// RR Setup; FAQ 2.6, replacing an opening hand; cards beneath investigators are out of play.
import { investigatorBehavior, playerCardDef, scenarioBehavior } from './content'
import {
  actualDiscardIndex,
  discardLocked,
  getInvestigator,
  push,
  updateInvestigator,
} from './state'
import { nextInt } from './rng'
import type { GameState, Message, Choice, SkillTest } from './types'
/** Remove only the copy this commitment took from beneath, preserving hand duplicates. */
export function releaseCommittedBeneath(
  s: GameState,
  c: SkillTest['committed'][number],
): GameState {
  if (c.fromBeneath === undefined) return s
  return updateInvestigator(s, c.owner ?? c.by, (i) => ({
    ...i,
    beneath: (i.beneath ?? []).filter((code, n) => n !== c.fromBeneath || code !== c.code),
  }))
}
export function handleBeneath(s: GameState, m: Message): GameState | undefined {
  if (m.type === 'DiscardInvestigatorBeneath') {
    return updateInvestigator(s, m.investigator, (i) => ({
      ...i,
      discard: [...i.discard, ...(i.beneath ?? [])],
      beneath: [],
    }))
  }
  if (m.type === 'ChooseInvestigatorBeneath') {
    const i = getInvestigator(s, m.investigator)
    const cards = m.required && i.hand.includes(m.required) ? [m.required] : [...new Set(i.hand)]
    const choices: Choice[] = cards.map((code) => ({
      label: 'choice.placeInvestigatorBeneath',
      params: { card: playerCardDef(code)?.name ?? code },
      target: { type: 'hand', code },
      then: [{ type: 'PlaceInvestigatorBeneath', investigator: i.id, code }],
    }))
    if (!choices.length) return s
    if (!s.interactive) return push(s, ...choices[0]!.then)
    return push(s, {
      type: 'Ask',
      investigator: i.id,
      question: {
        kind: 'chooseOne',
        alwaysAsk: true,
        prompt: 'prompt.placeInvestigatorBeneath',
        choices,
      },
    })
  }
  if (m.type === 'PlaceInvestigatorBeneath') {
    const i = getInvestigator(s, m.investigator),
      at = i.hand.indexOf(m.code)
    if (at < 0 || i.beneath?.length) return s
    return updateInvestigator(s, i.id, (x) => ({
      ...x,
      hand: x.hand.filter((_, n) => n !== at),
      beneath: [m.code],
    }))
  }
  if (m.type === 'StoreBeneath') {
    const i = getInvestigator(s, m.investigator)
    const at =
      m.from === 'hand'
        ? i.hand.indexOf(m.code)
        : discardLocked(s, i.id)
          ? -1
          : actualDiscardIndex(s, i.id, m.code)
    if (at < 0 || i.eliminated || (i.beneath ?? []).length >= m.maximum) return s
    return push(
      updateInvestigator(s, i.id, (x) => ({
        ...x,
        [m.from]: x[m.from].filter((_, n) => n !== at),
        beneath: [...(x.beneath ?? []), m.code],
      })),
      ...(m.then ?? []),
    )
  }
  if (m.type === 'SwapBeneath') {
    const i = getInvestigator(s, m.investigator)
    const below = (i.beneath ?? []).indexOf(m.beneath),
      at = i.hand.indexOf(m.hand)
    if (below < 0 || at < 0) return s
    return updateInvestigator(s, i.id, (x) => ({
      ...x,
      hand: x.hand.map((c, n) => (n === at ? m.beneath : c)),
      beneath: x.beneath!.map((c, n) => (n === below ? m.hand : c)),
    }))
  }
  if (m.type === 'SwapEventBeneath') {
    const i = getInvestigator(s, m.investigator)
    return updateInvestigator(s, i.id, (x) => ({
      ...x,
      hand: [...x.hand, ...(x.beneath ?? [])],
      beneath: [m.code],
    }))
  }
  if (m.type === 'DoubleBeneathIcons') {
    const t = s.skillTest
    if (!t || t.investigator !== m.investigator) return s
    return {
      ...s,
      skillTest: {
        ...t,
        committed: t.committed.map((c) =>
          c.by === m.investigator && c.fromBeneath !== undefined
            ? { ...c, iconMultiplier: (c.iconMultiplier ?? 1) * 2 }
            : c,
        ),
      },
    }
  }
  if (m.type === 'StoreOpeningBeneath') {
    const i = getInvestigator(s, m.investigator),
      rule = investigatorBehavior(i.id)?.openingReplacement,
      at = i.hand.indexOf(m.code)
    if (!rule || at < 0 || (i.beneath ?? []).length >= rule.maximum || !rule.canStore(m.code))
      return s
    return updateInvestigator(s, i.id, (x) => ({
      ...x,
      hand: x.hand.filter((_, n) => n !== at),
      beneath: [...(x.beneath ?? []), m.code],
    }))
  }
  if (m.type === 'ChooseOpeningBeneath') {
    const i = getInvestigator(s, m.investigator),
      rule = investigatorBehavior(i.id)?.openingReplacement
    const cards =
      rule && (i.beneath ?? []).length < m.maximum ? [...new Set(i.hand)].filter(rule.canStore) : []
    if (!s.interactive || !cards.length)
      return push(s, { type: 'DiscardOpeningExcess', investigator: i.id, keep: m.keep })
    return push(s, {
      type: 'Ask',
      investigator: i.id,
      question: {
        kind: 'chooseOne',
        alwaysAsk: true,
        prompt: 'prompt.openingBeneath',
        choices: [
          ...cards.map((code) => ({
            label: 'choice.openingBeneath',
            params: { card: playerCardDef(code)?.name ?? code, n: (i.beneath ?? []).length },
            target: { type: 'hand' as const, code },
            then: [{ type: 'StoreOpeningBeneath' as const, investigator: i.id, code }, m],
          })),
          {
            label: 'choice.openingBeneathDone',
            then: [{ type: 'DiscardOpeningExcess', investigator: i.id, keep: m.keep }],
          },
        ],
      },
    })
  }
  if (m.type === 'DiscardOpeningExcess') {
    const i = getInvestigator(s, m.investigator)
    if (i.hand.length <= m.keep) return s
    const choices: Choice[] = [...new Set(i.hand)].map((code) => ({
      label: 'choice.openingDiscard',
      params: { card: playerCardDef(code)?.name ?? code, n: i.hand.length - m.keep },
      target: { type: 'hand', code },
      then: [
        { type: 'DiscardFromHand', investigator: i.id, card: code, deferHandReaction: true },
        m,
      ],
    }))
    if (!s.interactive) return push(s, ...choices[0]!.then)
    return push(s, {
      type: 'Ask',
      investigator: i.id,
      question: { kind: 'chooseOne', alwaysAsk: true, prompt: 'prompt.openingDiscard', choices },
    })
  }
  if (m.type === 'DrawInvestigatorBeneath') {
    const i = getInvestigator(s, m.investigator),
      card = i.beneath?.[m.index]
    if (!card || i.eliminated || scenarioBehavior(s.scenarioId)?.cannotDrawCards?.(s, i.id))
      return s
    return push(
      updateInvestigator(s, i.id, (x) => ({
        ...x,
        beneath: (x.beneath ?? []).filter((_, n) => n !== m.index),
        hand: [...x.hand, card],
      })),
      { type: 'Forced', trigger: { type: 'whenCardsDrawn', investigator: i.id, amount: 1 } },
      { type: 'Forced', trigger: { type: 'afterDrawCard', investigator: i.id, card } },
      { type: 'Forced', trigger: { type: 'afterCardsDrawn', investigator: i.id, amount: 1 } },
    )
  }
  if (m.type === 'RemoveRandomBeneath') {
    const i = getInvestigator(s, m.investigator),
      cards = i.beneath ?? []
    if (!cards.length) return push(s, ...m.otherwise)
    const [at, rng] = nextInt(s.rng, cards.length)
    return updateInvestigator({ ...s, rng }, i.id, (x) => ({
      ...x,
      beneath: (x.beneath ?? []).filter((_, n) => n !== at),
    }))
  }
  return undefined
}
