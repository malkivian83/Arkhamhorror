import {
  assetVitals,
  getInvestigator,
  playerCardDef,
  setAsideCards,
  type Asset,
  type Choice,
  type DamageHolder,
  type GameState,
  type Message,
  type ReactionOption,
} from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  mayParticipate,
  option,
  registerAdvancedCard,
} from '../advanced-tests/common'
import { CLASSIFIED_SPECIES } from '../bonded-cards/register'
const code = '10061'
const GROWTH = '10045'
type Kind = 'damage' | 'horror'
type Move = { from: DamageHolder; kind: Kind }
const KINDS: Kind[] = ['damage', 'horror']
/** Room left for damage or horror: what is moved cannot exceed its health or sanity. */
const room = (s: GameState, a: Asset, kind: Kind) => {
  const v = assetVitals(a, s)
  return Math.max(0, ((kind === 'damage' ? v.health : v.sanity) ?? 0) - a[kind])
}
const sources = (s: GameState, a: Asset, planned: Move[]) => {
  const here = getInvestigator(s, a.owner).location
  if (here === null) return []
  const holders = [
    ...s.investigators
      .filter((i) => !i.eliminated && i.location === here)
      .map((i) => ({ holder: { type: 'investigator' as const, id: i.id }, name: i.name, on: i })),
    ...Object.values(s.assets)
      .filter(
        (x) =>
          x.id !== a.id &&
          getInvestigator(s, x.owner).location === here &&
          playerCardDef(x.code)?.traits.includes('Ally'),
      )
      .map((x) => ({
        holder: { type: 'asset' as const, id: x.id },
        name: cardName(x.code),
        on: x,
      })),
  ]
  return holders.flatMap(({ holder, name, on }) =>
    KINDS.filter(
      (kind) =>
        planned.filter((m) => m.kind === kind).length < room(s, a, kind) &&
        planned.filter(
          (m) => m.kind === kind && m.from.type === holder.type && m.from.id === holder.id,
        ).length < on[kind],
    ).map((kind) => ({ holder, name, kind })),
  )
}
const heal = (s: GameState, a: Asset, n: number): Message[] => {
  const damage = Math.min(a.damage, n)
  const least = Math.max(0, n - a.horror)
  const choices: Choice[] = []
  for (let d = Math.min(least, damage); d <= damage; d++)
    choices.push({
      label: 'choice.myconidHeal',
      params: { damage: d, horror: Math.min(a.horror, n - d) },
      then: [
        {
          type: 'HealAsset',
          asset: a.id,
          damage: d,
          horror: Math.min(a.horror, n - d),
          healer: a.owner,
        },
      ],
    })
  return ask(a.owner, choices)
}
const move = (s: GameState, a: Asset, n: number, planned: Move[]): Message[] => {
  const options = planned.length < n ? sources(s, a, planned) : []
  if (!options.length)
    return planned.map((m, at) => ({
      type: 'MoveDamage' as const,
      from: m.from,
      to: { type: 'asset' as const, id: a.id },
      kind: m.kind,
      by: a.owner,
      ...(at < planned.length - 1 ? { deferDefeat: true } : {}),
    }))
  return ask(
    a.owner,
    options.map((o) => ({
      label: o.kind === 'damage' ? 'choice.myconidDamage' : 'choice.myconidHorror',
      params: { name: o.name, left: n - planned.length },
      target: o.holder,
      then: [
        continuation(code, a.owner, 'move', {
          asset: a.id,
          n,
          planned: JSON.stringify([...planned, { from: o.holder, kind: o.kind }]),
        }),
      ],
    })),
  )
}
const options = (s: GameState, a: Asset): ReactionOption[] => {
  if (!mayParticipate(s, a.owner)) return []
  const healing = a.damage + a.horror > 0
  const moving = sources(s, a, []).length > 0
  return [
    ...(setAsideCards(s, a.owner, GROWTH, true).length
      ? [
          {
            ...option(
              a,
              [
                {
                  type: 'TakeSetAside' as const,
                  investigator: a.owner,
                  code: GROWTH,
                  count: 1,
                  to: 'hand' as const,
                  bonded: true,
                },
              ],
              ':growth',
            ),
            label: 'ability.bonded.search',
            limit: { per: 'round' as const },
          },
        ]
      : []),
    ...(a.uses > 0
      ? [...(healing ? (['heal'] as const) : []), ...(moving ? (['move'] as const) : [])].map(
          (step) => ({
            ...option(
              a,
              [
                { type: 'SpendUses' as const, asset: a.id, amount: a.uses },
                continuation(code, a.owner, step, { asset: a.id, n: a.uses, planned: '[]' }),
              ],
              ':' + step,
            ),
            label: step === 'heal' ? 'ability.myconidHeal' : 'ability.myconidMove',
            params: { card: cardName(code), n: a.uses },
          }),
        )
      : []),
  ]
}
registerAdvancedCard({
  code,
  limitTitle: true,
  requiredResearch: CLASSIFIED_SPECIES,
  fastOptions: options,
  abilities: (s, a) => options(s, a).map((o) => ({ ...o, actions: 0, provokes: false })),
  effect: (s, by, step, d) => {
    const a = s.assets[String(d.asset)]
    if (!a || a.owner !== by) return []
    if (step === 'heal') return heal(s, a, Number(d.n))
    return step === 'move' ? move(s, a, Number(d.n), JSON.parse(String(d.planned)) as Move[]) : []
  },
})
