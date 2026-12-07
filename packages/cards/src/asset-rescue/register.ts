// RR: Moving Damage/Horror, Defeat, Ownership and Control, Fast, Damage Assignment.
import {
  assetVitals,
  discardLocked,
  getInvestigator,
  playerCardDef,
  scenarioBehavior,
  type GameState,
  type Message,
} from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  registerAdvancedCard as registerPlayerCard,
} from '../advanced-tests/common'
type Allocation = { asset: string; damage: number; horror: number }[]
function targets(s: GameState, by: string) {
  const here = getInvestigator(s, by).location
  return here === null
    ? []
    : Object.values(s.assets).filter(
        (a) =>
          !getInvestigator(s, a.owner).eliminated && getInvestigator(s, a.owner).location === here,
      )
}
function allocate(s: GameState, by: string, allocation: Allocation): Message[] {
  const i = getInvestigator(s, by),
    spent = {
      damage: allocation.reduce((n, p) => n + p.damage, 0),
      horror: allocation.reduce((n, p) => n + p.horror, 0),
    }
  const total = spent.damage + spent.horror
  const finish: Message[] = [
    {
      type: 'MoveDamageToAssets',
      investigator: by,
      allocation,
      forEachDefeated: [{ type: 'DrawCards', investigator: by, amount: 1 }],
    },
  ]
  if (total >= 5) return finish
  return ask(
    by,
    [
      ...targets(s, by).flatMap((a) =>
        (['damage', 'horror'] as const)
          .filter(
            (kind) =>
              i[kind] > spent[kind] &&
              assetVitals(a, s)[kind === 'damage' ? 'health' : 'sanity'] !== undefined,
          )
          .map((kind) => {
            const next = allocation.map((p) => ({ ...p })),
              part = next.find((p) => p.asset === a.id)
            if (part) part[kind]++
            else
              next.push({
                asset: a.id,
                damage: kind === 'damage' ? 1 : 0,
                horror: kind === 'horror' ? 1 : 0,
              })
            return {
              label: kind === 'damage' ? 'choice.rescueMoveDamage' : 'choice.rescueMoveHorror',
              params: { card: cardName(a.code) },
              target: { type: 'asset' as const, id: a.id },
              then: [continuation('10115', by, 'allocate', { allocation: JSON.stringify(next) })],
            }
          }),
      ),
      { label: 'choice.rescueFinish', params: { n: total }, then: finish },
    ],
    true,
  )
}
export function registerAssetRescue(code: string): void {
  if (code === '09024') {
    registerPlayerCard({
      code,
      soaksAtLocation: true,
      simultaneousAssignment: true,
      assignedOnlyFromTreacheries: true,
    })
    return
  }
  if (code === '10115') {
    registerPlayerCard({
      code,
      additionalPlayActions: 1,
      removeAfterPlay: true,
      canPlay: (s, by) => {
        const i = getInvestigator(s, by)
        return targets(s, by).some((a) => {
          const v = assetVitals(a, s)
          return (
            (i.damage > 0 && v.health !== undefined) || (i.horror > 0 && v.sanity !== undefined)
          )
        })
      },
      play: (s, by) => allocate(s, by, []),
      effect: (s, by, step, d) =>
        step === 'allocate' ? allocate(s, by, JSON.parse(String(d.allocation)) as Allocation) : [],
    })
    return
  }
  if (code === '08102') {
    registerPlayerCard({
      code,
      canPlay: () => false,
      observesAssetDiscards: true,
      handReactions: (s, t, by) => {
        if (s.phase === 'setup') return []
        if (t.type !== 'assetDefeated' && !(t.type === 'afterAssetDiscarded' && t.byCardEffect))
          return []
        const a = t.asset,
          controller = getInvestigator(s, a.owner),
          i = getInvestigator(s, by),
          owner = getInvestigator(s, a.originalOwner ?? a.owner)
        if (
          !playerCardDef(a.code)?.traits.includes('Ally') ||
          i.location === null ||
          i.location !== controller.location ||
          owner.eliminated
        )
          return []
        const choices = [
          ...(!discardLocked(s, owner.id) &&
          t.discardedCopiesBefore !== undefined &&
          owner.discard.filter((c) => c === a.code).length > t.discardedCopiesBefore &&
          owner.discard.includes(a.code)
            ? [
                {
                  label: 'choice.returnToHand',
                  params: { card: cardName(a.code) },
                  then: [{ type: 'DiscardToHand' as const, investigator: owner.id, code: a.code }],
                },
              ]
            : []),
          ...(!scenarioBehavior(s.scenarioId)?.cannotDrawCards?.(s, owner.id)
            ? [
                {
                  label: 'choice.drawCards',
                  params: { n: 3 },
                  then: [{ type: 'DrawCards' as const, investigator: owner.id, amount: 3 }],
                },
              ]
            : []),
        ]
        return choices.length
          ? [
              {
                key:
                  'hand:' +
                  code +
                  ':' +
                  (i.roundPlays?.round === s.round
                    ? i.roundPlays.codes.filter((c) => c === code).length
                    : 0),
                investigator: by,
                label: 'ability.playCard',
                params: { card: cardName(code) },
                target: { type: 'hand', code },
                then: [
                  { type: 'PlayCard', investigator: by, code, effect: ask(by, choices, true) },
                ],
              },
            ]
          : []
      },
    })
    return
  }
  throw Error('Unreviewed asset rescue card ' + code)
}
