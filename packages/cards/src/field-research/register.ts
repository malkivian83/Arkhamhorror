// RR: Triggered Abilities, Skill Tests, Placing Clues, Blank; Orphic Theory FAQ 13/01/2023.
import {
  getInvestigator,
  playerCardDef,
  cluesBlocked,
  testMargin,
  type Asset,
  type GameState,
  type AbilityOption,
} from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  mayParticipate,
  registerAdvancedCard as registerPlayerCard,
} from '../advanced-tests/common'
function blankOptions(s: GameState, a: Asset): AbilityOption[] {
  if (a.uses < 1 || s.phase === 'setup' || !mayParticipate(s, a.owner)) return []
  return Object.values(s.treacheries)
    .filter(
      (t) =>
        t.placement.type !== 'limbo' &&
        !t.hidden &&
        !t.keywords.includes('hidden') &&
        !playerCardDef(t.code)?.weakness &&
        (!playerCardDef(t.code) || playerCardDef(t.code)?.type === 'treachery') &&
        t.blankedUntilRound !== s.round &&
        (t.placement.type !== 'enemy' ||
          (s.enemies[t.placement.enemy] &&
            !s.enemies[t.placement.enemy]!.traits?.includes('Elite'))),
    )
    .map((t) => ({
      key: a.id + ':blank:' + t.id,
      label: 'ability.fieldBlank',
      params: { card: t.name },
      target: { type: 'treachery' as const, id: t.id },
      actions: 0,
      provokes: false,
      costs: [{ type: 'SpendUses', asset: a.id, amount: 1 }],
      then: [{ type: 'BlankTreacheryForRound', treachery: t.id }],
    }))
}
export function registerFieldResearch(code: string): void {
  if (code === '09045') {
    registerPlayerCard({
      code,
      reactions: (s, t, a) =>
        s.phase !== 'setup' &&
        t.type === 'afterCluesSpentOrPlaced' &&
        t.playerCardPlacement !== undefined &&
        t.investigator === a.owner
          ? [
              {
                key: a.id + ':evidence',
                investigator: a.owner,
                label: 'ability.fieldEvidence',
                params: { card: cardName(code), n: t.amount },
                target: { type: 'asset', id: a.id },
                then: [{ type: 'AddUses', asset: a.id, amount: t.amount }],
              },
            ]
          : [],
      abilities: (_s, a) => [
        {
          key: a.id + ':notes',
          label: 'ability.fieldNotes',
          actions: 1,
          provokes: true,
          then: [
            {
              type: 'BeginSkillTest',
              investigator: a.owner,
              source: a.id,
              skill: 'intellect',
              difficulty: 0,
              kind: {
                type: 'effect',
                source: cardName(code),
                onSuccess: [continuation(code, a.owner, 'discover', { asset: a.id })],
                onFail: [],
                onFailEach: [],
              },
            },
          ],
        },
      ],
      effect: (s, by, step, d) => {
        const a = s.assets[String(d.asset)],
          i = getInvestigator(s, by)
        if (step === 'spend') {
          const left = Number(d.left)
          if (
            left < 1 ||
            !a ||
            a.uses < 1 ||
            i.location === null ||
            !s.locations[i.location]?.clues ||
            cluesBlocked(s, by)
          )
            return []
          return ask(
            by,
            [
              {
                label: 'choice.fieldEvidenceSpend',
                params: { n: 1 },
                then: [
                  { type: 'SpendUses', asset: a.id, amount: 1, own: true },
                  { type: 'DiscoverClues', investigator: by, location: i.location, amount: 1 },
                  continuation(code, by, 'spend', { asset: a.id, left: left - 1 }),
                ],
              },
              { label: 'choice.skip', then: [] },
            ],
            true,
          )
        }
        if (step !== 'discover') return []
        const t = s.skillTest
        if (
          !a ||
          !t ||
          !t.succeeded ||
          i.location === null ||
          !s.locations[i.location]?.clues ||
          cluesBlocked(s, by)
        )
          return []
        const max = Math.min(a.uses, Math.max(0, testMargin(t)))
        if (max < 1) return []
        return [continuation(code, by, 'spend', { asset: a.id, left: Math.max(0, testMargin(t)) })]
      },
    })
    return
  }
  if (code === '09051') {
    registerPlayerCard({
      code,
      abilities: (s, a) => blankOptions(s, a),
      fastOptions: (s, a) =>
        blankOptions(s, a).map((o) => ({
          key: o.key,
          investigator: a.owner,
          label: o.label,
          ...(o.params ? { params: o.params } : {}),
          ...(o.target ? { target: o.target } : {}),
          then: [...(o.costs ?? []), ...o.then],
        })),
    })
    return
  }
  throw Error('Unreviewed field research card ' + code)
}
