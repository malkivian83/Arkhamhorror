// RR: Damage and Horror, Cancel, Ignore, Attach To, Mythos Phase, Ownership and Control.
import {
  assetVitals,
  getInvestigator,
  investigatorsAt,
  losesNextTurnActions,
  playerCardDef,
  type Choice,
  type GameState,
  type Message,
  type Trigger,
} from '@lcg/engine'
import { ask, cardName, continuation, option, registerAdvancedCard } from '../advanced-tests/common'

const DELAY = '05021'
const ARMOR = '07189'
const SHIELD = '11071'
const DENY = ['05032', '05280']

/** Damage and horror still pending from the effect whose window is open. */
export function pendingDamage(s: GameState, investigator: string) {
  const m = s.queue.find(
    (q): q is Extract<Message, { type: 'TakeDamage' }> =>
      q.type === 'TakeDamage' && !!q.damageWindowResolved && q.investigator === investigator,
  )
  return { damage: m?.damage ?? 0, horror: m?.horror ?? 0 }
}
const here = (s: GameState, by: string) => {
  const at = getInvestigator(s, by).location
  return at === null ? [] : investigatorsAt(s, at)
}
const yourTurn = (s: GameState, by: string) => s.activeTurn === by

registerAdvancedCard({
  code: DELAY,
  canPlay: yourTurn,
  play: (s, by) =>
    ask(
      by,
      here(s, by).map((i) => ({
        label: 'choice.investigator',
        params: { name: i.name },
        target: { type: 'investigator', id: i.id },
        then: [{ type: 'PutEventIntoPlay', investigator: by, code: DELAY, controller: i.id }],
      })),
    ),
  reactions: (s, t, a) => {
    if (t.type !== 'whenDealtDamage' || t.investigator !== a.owner) return []
    const p = pendingDamage(s, a.owner)
    return p.damage + p.horror > 0
      ? [
          {
            ...option(a, [
              { type: 'DiscardAsset', asset: a.id, asCost: true },
              { type: 'ReducePendingDamage', investigator: a.owner, ...p },
            ]),
            label: 'ability.cancelDealt',
          },
        ]
      : []
  },
  forced: (_s, t, a) =>
    t.type === 'mythosPhaseEnds' ? [continuation(DELAY, a.owner, 'upkeep', { asset: a.id })] : [],
  effect: (s, by, step, d) => {
    const id = String(d.asset)
    if (step !== 'upkeep' || !s.assets[id]) return []
    const discard: Message = { type: 'DiscardAsset', asset: id }
    return getInvestigator(s, by).resources < 2
      ? [discard]
      : ask(by, [
          {
            label: 'choice.keepPaying',
            params: { n: 2, card: cardName(DELAY) },
            then: [{ type: 'SpendResources', investigator: by, amount: 2 }],
          },
          { label: 'choice.discard', params: { card: cardName(DELAY) }, then: [discard] },
        ])
  },
})

const opposite = (s: GameState, by: string, aspect: string, n: number): Message => {
  switch (aspect) {
    case 'cards':
      return { type: 'DrawCards', investigator: by, amount: n }
    case 'resources':
      return { type: 'GainResources', investigator: by, amount: n }
    case 'actions':
      return losesNextTurnActions(s, by)
        ? { type: 'NextTurnBenefits', investigator: by, actions: n, code: '05280' }
        : { type: 'GainActions', investigator: by, amount: n }
    default:
      return {
        type: 'Heal',
        investigator: by,
        healer: by,
        damage: aspect === 'damage' ? n : 0,
        horror: aspect === 'horror' ? n : 0,
      }
  }
}
/** What the window offers to ignore, with the amount that would actually be suffered. */
function aspects(s: GameState, t: Trigger, by: string): { aspect: string; n: number }[] {
  if (t.type === 'whenWouldLose' && t.investigator === by)
    return s.queue.some((m) => m.interrupted && 'investigator' in m && m.investigator === by)
      ? [{ aspect: t.aspect, n: t.amount }]
      : []
  if (t.type !== 'whenDealtDamage' || t.investigator !== by || !t.encounter) return []
  const p = pendingDamage(s, by)
  return (['damage', 'horror'] as const).flatMap((aspect) =>
    p[aspect] > 0 ? [{ aspect, n: p[aspect] }] : [],
  )
}
for (const code of DENY)
  registerAdvancedCard({
    code,
    canPlay: () => false,
    observesLosses: true,
    handReactions: (s, t, by) =>
      aspects(s, t, by).map(({ aspect, n }) => ({
        key: 'hand:' + code + ':' + aspect,
        investigator: by,
        label: 'ability.deny_' + aspect,
        params: { card: cardName(code), n },
        target: { type: 'hand', code },
        then: [
          {
            type: 'PlayCard',
            investigator: by,
            code,
            effect: [
              aspect === 'damage' || aspect === 'horror'
                ? {
                    type: 'ReducePendingDamage',
                    investigator: by,
                    damage: aspect === 'damage' ? n : 0,
                    horror: aspect === 'horror' ? n : 0,
                  }
                : { type: 'CancelPendingLoss', investigator: by },
              ...(code === '05280' ? [opposite(s, by, aspect, n)] : []),
            ],
          },
        ],
      })),
  })

registerAdvancedCard({
  code: ARMOR,
  unlimitedVitals: true,
  simultaneousAssignment: true,
  playAsset: (s, by, entry) =>
    ask(
      by,
      here(s, by).map((i) => ({
        label: 'choice.investigator',
        params: { name: i.name },
        target: { type: 'investigator', id: i.id },
        then: [
          i.id === by
            ? entry
            : {
                ...entry,
                investigator: i.id,
                playedBy: by,
                originalOwner: entry.originalOwner ?? by,
              },
        ],
      })),
    ),
  forced: (s, t, a) => {
    if (t.type !== 'afterAssetDamaged' || t.asset !== a.id || t.damage + t.horror <= 0) return []
    const owner = getInvestigator(s, a.originalOwner ?? a.owner)
    if (owner.eliminated) return []
    return [
      {
        type: 'BeginSkillTest',
        investigator: owner.id,
        source: a.id,
        skill: 'willpower',
        difficulty: a.damage + a.horror,
        kind: {
          type: 'effect',
          source: cardName(ARMOR),
          onSuccess: [],
          onFail: [
            continuation(ARMOR, a.owner, 'broken', {
              asset: a.id,
              damage: t.damage,
              horror: t.horror,
            }),
          ],
          onFailEach: [],
        },
      },
    ]
  },
  // The damage was already dealt: it is only assigned again, without new "when dealt" windows.
  effect: (s, by, step, d) =>
    step !== 'broken' || !s.assets[String(d.asset)]
      ? []
      : [
          { type: 'DiscardAsset', asset: String(d.asset) },
          {
            type: 'TakeDamage',
            investigator: by,
            damage: Number(d.damage),
            horror: Number(d.horror),
            damageWindowResolved: true,
            source: cardName(ARMOR),
          },
        ],
})

const shieldTargets = (s: GameState, by: string): Choice[] => {
  const people = here(s, by)
  const attach = (type: 'investigator' | 'asset', id: string): Message[] => [
    { type: 'PutEventIntoPlay', investigator: by, code: SHIELD, shieldOf: { type, id } },
  ]
  return [
    ...people.map((i): Choice => ({
      label: 'choice.investigator',
      params: { name: i.name },
      target: { type: 'investigator', id: i.id },
      then: attach('investigator', i.id),
    })),
    ...Object.values(s.assets)
      .filter((a) => {
        const v = assetVitals(a, s)
        return (
          people.some((i) => i.id === a.owner) &&
          (v.health !== undefined || v.sanity !== undefined) &&
          !!playerCardDef(a.code)
        )
      })
      .map((a): Choice => ({
        label: 'choice.attachUpgrade',
        params: { card: cardName(a.code) },
        target: { type: 'asset', id: a.id },
        then: attach('asset', a.id),
      })),
  ]
}
registerAdvancedCard({
  code: SHIELD,
  canPlay: yourTurn,
  play: (s, by) => ask(by, shieldTargets(s, by)),
})
