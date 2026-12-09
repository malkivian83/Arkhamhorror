// RR: Chaos Token Revelation ST.3, Card Abilities, Committing Cards, Peril.
import {
  canCommitFrom,
  commitIcons,
  getInvestigator,
  type GameState,
  type Choice,
} from '@lcg/engine'
import {
  registerAdvancedCard as registerPlayerCard,
  ask,
  cardName,
  continuation,
  mayParticipate,
} from '../advanced-tests/common'
const code = '07160'
function choices(s: GameState, actor: string): Choice[] {
  const t = s.skillTest
  if (!t || !mayParticipate(s, actor)) return []
  const commits: Choice[] = [...new Set(getInvestigator(s, actor).hand)]
    .filter((c) => canCommitFrom(s, actor, c, 'hand', true))
    .map((c) => ({
      label: 'choice.commit',
      params: { card: cardName(c), icons: commitIcons(s, t, c, actor, 'hand') },
      then: [{ type: 'CommitCard', investigator: actor, code: c, byEffect: true }],
    }))
  return [
    ...commits,
    ...t.committed.flatMap((c, index): Choice[] =>
      c.by === actor && !c.returnToHand && !c.putIntoPlay
        ? [
            {
              label: 'choice.returnToHand',
              params: { card: cardName(c.code) },
              then: [{ type: 'ReturnCommittedCard', index }],
            },
          ]
        : [],
    ),
  ]
}
function availableActors(s: GameState, by: string): string[] {
  if (!s.skillTest) return []
  let removed = false
  const preview = {
    ...s,
    investigators: s.investigators.map((i) =>
      i.id === by
        ? {
            ...i,
            hand: i.hand.filter((c) => {
              if (c === code && !removed) {
                removed = true
                return false
              }
              return true
            }),
          }
        : i,
    ),
  }
  return [...new Set([by, s.skillTest.investigator])].filter(
    (id) => choices(preview, id).length > 0,
  )
}
export function registerButterflyEffect(c: string): void {
  if (c !== code) throw Error(c)
  registerPlayerCard({
    code,
    canPlay: (s, by) =>
      s.phase !== 'setup' &&
      s.skillTest?.revealing !== undefined &&
      typeof s.skillTest.revealing.face !== 'number' &&
      getInvestigator(s, by).location !== null &&
      getInvestigator(s, by).location === getInvestigator(s, s.skillTest.investigator).location &&
      availableActors(s, by).length > 0,
    handReactions: (s, t, by) => {
      if (
        s.phase === 'setup' ||
        t.type !== 'whenRevealChaosToken' ||
        typeof t.token === 'number' ||
        !s.skillTest ||
        getInvestigator(s, by).location === null ||
        getInvestigator(s, by).location !== getInvestigator(s, t.investigator).location
      )
        return []
      const who = availableActors(s, by),
        plays = getInvestigator(s, by).roundPlays
      return who.length
        ? [
            {
              key:
                code +
                ':' +
                (plays?.round === s.round ? plays.codes.filter((c) => c === code).length : 0),
              investigator: by,
              label: 'ability.playCard',
              params: { card: cardName(code) },
              target: { type: 'hand', code },
              then: [
                {
                  type: 'PlayCard',
                  investigator: by,
                  code,
                  effect: ask(
                    by,
                    who.map((actor) => ({
                      label: 'choice.investigator',
                      params: { name: getInvestigator(s, actor).name },
                      then: [continuation(code, by, 'act', { actor })],
                    })),
                    true,
                  ),
                },
              ],
            },
          ]
        : []
    },
    effect: (s, _by, step, d) =>
      step === 'act'
        ? ask(
            String(d.actor),
            [...choices(s, String(d.actor)), { label: 'choice.skip', then: [] }],
            true,
          )
        : [],
  })
}
