import { playerCardDef } from './content'
import type { Investigator, GameState, InvestigatorId, Message, SkillTest } from './types'

/** ST.7 redirects results aimed at the tester, never ownership, the test itself or third parties. */
export function failureConsequences(
  messages: Message[],
  from: InvestigatorId,
  to: InvestigatorId,
): Message[] {
  return messages.map((m) => {
    const result = 'investigator' in m && m.investigator === from ? { ...m, investigator: to } : m
    if (result.type === 'Ask')
      return {
        ...result,
        question: {
          ...result.question,
          choices: result.question.choices.map((c) => ({
            ...c,
            then: failureConsequences(c.then, from, to),
          })),
        },
      }
    switch (result.type) {
      case 'IfEnemyLeads':
        return {
          ...result,
          then: failureConsequences(result.then, from, to),
          ...(result.otherwise
            ? { otherwise: failureConsequences(result.otherwise, from, to) }
            : {}),
        }
      case 'IfTestResult':
      case 'IfSymbolRevealed':
      case 'ForEachPointFailed':
      case 'IfEnemyDefeated':
        return { ...result, then: failureConsequences(result.then, from, to) }
      default:
        return result
    }
  })
}

export function victorySkillIcons(state: GameState, test: SkillTest): number {
  const card = test.onTreachery && state.treacheries[test.onTreachery]
  if (!card) return 0
  return (
    state.victorySkills?.reduce(
      (sum, a) =>
        sum +
        (a.name === card.name && a.treachery !== card.id
          ? (playerCardDef(a.skill)?.icons?.wild ?? 0)
          : 0),
      0,
    ) ?? 0
  )
}

/** Victory moves remove the last matching code. Leaving the display breaks the physical link permanently. */
export function settleVictorySkills(before: GameState, state: GameState): GameState {
  if (
    !state.victorySkills?.length ||
    before.victoryDisplay === state.victoryDisplay ||
    before.victoryDisplay.length <= state.victoryDisplay.length
  )
    return state
  const keep = state.victorySkills.filter(
    (a) => state.victoryDisplay.filter((code) => code === a.code).length >= a.occurrence,
  )
  if (keep.length === state.victorySkills.length) return state
  const investigators = state.investigators.map((i) => {
    const cards = state
      .victorySkills!.filter((a) => a.owner === i.id && !keep.includes(a))
      .map((a) => a.skill)
    return cards.length && !i.eliminated ? { ...i, discard: [...i.discard, ...cards] } : i
  })
  return { ...state, investigators, victorySkills: keep }
}

export function markForTests(i: Investigator, code: string): Investigator {
  const occurrence = i.discard.filter((c) => c === code).length + 1
  return {
    ...i,
    discard: [...i.discard, code],
    writtenInStars: [...(i.writtenInStars ?? []), { code, occurrence }],
  }
}
export function discardOccurrence(i: Investigator, code: string, n: number): number {
  return i.discard.findIndex((c) => c === code && --n === 0)
}

/** A marked card leaving discard loses permission. A normal ST.8 discard renews it. */
export function settleMarks(before: GameState, s: GameState, message: Message): GameState {
  if (!before.investigators.some((i) => i.writtenInStars?.length)) return s
  let changed = false
  const investigators = s.investigators.map((i) => {
    if (!i.writtenInStars?.length) return i
    const old = before.investigators.find((o) => o.id === i.id)
    const ended =
      message.type === 'EndTurn' && message.investigator === i.id && s.activeTurn !== i.id
    if (!ended && old?.discard === i.discard) return i
    const keep = ended
      ? []
      : i.writtenInStars.flatMap((m) => {
          if (
            message.type === 'CommitCard' &&
            message.investigator === i.id &&
            message.code === m.code &&
            message.markedOccurrence !== undefined &&
            old &&
            old.discard.length > i.discard.length
          ) {
            if (m.occurrence === message.markedOccurrence) return []
            if (m.occurrence > message.markedOccurrence)
              return [{ ...m, occurrence: m.occurrence - 1 }]
          }
          return discardOccurrence(i, m.code, m.occurrence) < 0 ? [] : [m]
        })
    changed = true
    const { writtenInStars: _old, ...rest } = i
    return keep.length ? { ...rest, writtenInStars: keep } : rest
  })
  return changed ? { ...s, investigators } : s
}
