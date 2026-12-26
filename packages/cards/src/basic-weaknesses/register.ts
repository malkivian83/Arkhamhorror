// RR: Weaknesses, Revelation, Threat Area, Hidden, Permanent, Prey, Spawn, Direct Damage, Seal.
import {
  assetTraits,
  attackBlocked,
  distancesFrom,
  emptyArcaneSlots,
  enemiesAt,
  engagedEnemies,
  getInvestigator,
  getLocation,
  investigationBlocked,
  playerCardDef,
  registerEnemy,
  registerPlayerCard,
  registerTreachery,
  shroudOf,
  turnStartedAt,
  type AbilityOption,
  type Enemy,
  type EnemyBehavior,
  type EnemyCard,
  type GameState,
  type Message,
  type SlotType,
  type Treachery,
  type TreacheryBehavior,
} from '@lcg/engine'
import { ask, attackable, cardName, continuation } from '../dunwich-pilot/effects'
import { registerDamned } from './damned'

// ----- Shared pieces
const take = (
  investigator: string,
  damage: number,
  horror: number,
  code: string,
  direct = false,
): Message => ({
  type: 'TakeDamage',
  investigator,
  damage,
  horror,
  source: cardName(code),
  ...(direct ? { direct } : {}),
})
const place = (self: Treachery, investigator: string, hidden = false): Message => ({
  type: 'PlaceTreachery',
  treachery: self.id,
  placement: { type: 'threatArea', investigator },
  ...(hidden ? { hidden } : {}),
})
const discard = (self: Treachery): Message => ({
  type: 'DiscardTreachery',
  treachery: self.id,
  own: true,
})
const ability = (
  self: Treachery,
  actions: number,
  then: Message[],
  more: Partial<AbilityOption> = {},
): AbilityOption => ({
  key: self.id + ':discard',
  label: 'ability.discardTreachery',
  params: { card: self.name },
  target: { type: 'treachery', id: self.id },
  actions,
  provokes: true,
  then,
  ...more,
})
/** "[action][action]: Discard this card." */
const twoActions = (_s: GameState, self: Treachery): AbilityOption[] => [
  ability(self, 2, [discard(self)]),
]
/** A weakness that stays in its bearer's threat area. */
const threat = (b: Omit<TreacheryBehavior, 'revelation'>) => {
  registerPlayerCard({ code: b.code })
  registerTreachery({
    abilities: twoActions,
    ...b,
    revelation: (_s, by, self) => [place(self, by)],
  })
}
/** A weakness resolved and discarded when drawn. */
const resolved = (code: string, revelation: TreacheryBehavior['revelation']) => {
  registerPlayerCard({ code })
  registerTreachery({ code, revelation })
}
const turnEnds =
  (then: (self: Treachery) => Message[]): NonNullable<TreacheryBehavior['forced']> =>
  (_s, t, self) =>
    t.type === 'turnEnds' && t.investigator === self.owner ? then(self) : []

// ----- Threat area
threat({ code: '01098', skillModifier: (_s, self, t) => (t.investigator === self.owner ? -1 : 0) })
threat({
  code: '01099',
  forced: (_s, t, self) =>
    t.type === 'afterTakeDamage' && t.investigator === self.owner && t.horror > 0
      ? [take(self.owner, 1, 0, '01099', true)]
      : [],
})
threat({
  code: '01100',
  forced: (_s, t, self) =>
    t.type === 'afterTakeDamage' && t.investigator === self.owner && t.damage > 0
      ? [take(self.owner, 0, 1, '01100', true)]
      : [],
})
threat({ code: '02038', forced: turnEnds((t) => [take(t.owner!, 1, 0, '02038', true)]) })
threat({ code: '02039', forced: turnEnds((t) => [take(t.owner!, 0, 1, '02039', true)]) })
threat({ code: '03041', handSize: -5 })
threat({
  code: '05041',
  failsTies: (s, self, t) => {
    const here = self.owner ? getInvestigator(s, self.owner).location : null
    return here !== null && getInvestigator(s, t.investigator).location === here
  },
})
threat({ code: '06035', isolates: true })
threat({
  code: '06037',
  paralyzes: true,
  abilities: (_s, self) => [ability(self, 1, [discard(self)], { label: 'ability.wakeUp' })],
  forced: (_s, t, self) =>
    t.type === 'afterTakeDamage' && t.investigator === self.owner && t.damage + t.horror > 0
      ? [discard(self)]
      : [],
})
threat({
  code: '60404',
  forced: (_s, t, self) =>
    'investigator' in t &&
    t.investigator === self.owner &&
    ((t.type === 'afterRevealChaosToken' && t.token === 'autoFail') ||
      (t.type === 'afterTokenManipulated' && t.operation !== 'seal' && t.token === 'autoFail'))
      ? [take(self.owner!, 1, 1, '60404')]
      : [],
})
// Injuries and conditions healed as a point of damage or horror.
for (const [code, heals, actions] of [
  ['08130', 'damage', ['fight', 'activate']],
  ['08131', 'damage', ['move', 'resign', 'evade']],
  ['08132', 'horror', ['play', 'engage', 'resource']],
  ['08133', 'horror', ['parley', 'draw', 'investigate']],
] as const)
  threat({
    code,
    healsAs: heals,
    abilities: () => [],
    observesCompletedActions: true,
    forced: (s, t, self) =>
      t.type === 'afterCompletedAction' &&
      t.investigator === self.owner &&
      t.kinds.some((k) => (actions as readonly string[]).includes(k))
        ? [
            {
              type: 'SetTreacheryAbilityState',
              treachery: self.id,
              values: { turn: turnStartedAt(s) },
            },
          ]
        : [],
    bansActions: (s, self) => (self.abilityState?.turn === turnStartedAt(s) ? [...actions] : []),
  })

// Weaknesses that return to the deck unless something was done this round.
const did = (s: GameState, by: string, kind: string) => {
  const done = getInvestigator(s, by).roundSuccesses
  return done?.round === s.round && done.kinds.includes(kind)
}
const nagging = (
  code: string,
  done: (s: GameState, by: string) => boolean,
  harm: 'damage' | 'horror',
  abilities: NonNullable<TreacheryBehavior['abilities']>,
) =>
  threat({
    code,
    abilities,
    forced: (s, t, self) =>
      t.type === 'turnEnds' && t.investigator === self.owner && !done(s, t.investigator)
        ? [
            take(t.investigator, harm === 'damage' ? 1 : 0, harm === 'horror' ? 1 : 0, code),
            { type: 'ShuffleTreacheryIntoDeck', treachery: self.id },
          ]
        : [],
  })
nagging(
  '11126',
  (s, by) => {
    const actions = getInvestigator(s, by).roundActions
    return actions?.round === s.round && actions.kinds.some((k) => k === 'draw' || k === 'resource')
  },
  'horror',
  (s, self, by) => {
    const i = getInvestigator(s, by)
    return [
      ...(i.resources >= 3
        ? [
            ability(self, 1, [discard(self)], {
              key: self.id + ':resources',
              label: 'ability.downAndOutResources',
              costs: [{ type: 'SpendResources', investigator: by, amount: 3 }],
            }),
          ]
        : []),
      ...(i.hand.filter((c) => !playerCardDef(c)?.weakness).length >= 3
        ? [
            ability(self, 1, [discard(self)], {
              key: self.id + ':cards',
              label: 'ability.downAndOutCards',
              costs: [{ type: 'ChooseDiscardFromHand', investigator: by, amount: 3 }],
            }),
          ]
        : []),
    ]
  },
)
nagging(
  '11127',
  (s, by) => did(s, by, 'investigate'),
  'horror',
  (s, self, by) => {
    const here = getInvestigator(s, by).location
    return here === null || investigationBlocked(s, here)
      ? []
      : [
          ability(
            self,
            1,
            [
              {
                type: 'BeginSkillTest',
                investigator: by,
                skill: 'intellect',
                modifier: -2,
                difficulty: shroudOf(s, here),
                kind: { type: 'investigate', location: here, onSuccess: [discard(self)] },
              },
            ],
            { label: 'ability.weaknessInvestigate' },
          ),
        ]
  },
)
nagging(
  '11128',
  (s, by) => did(s, by, 'evade'),
  'damage',
  (s, self, by) =>
    engagedEnemies(s, by)
      .filter((e) => !e.cannotBeEvaded)
      .map((e) =>
        ability(
          self,
          1,
          [
            {
              type: 'BeginSkillTest',
              investigator: by,
              skill: 'agility',
              modifier: -2,
              difficulty: e.evade,
              kind: { type: 'evade', enemy: e.id, onSuccess: [discard(self)] },
            },
          ],
          {
            key: self.id + ':evade:' + e.id,
            label: 'ability.weaknessEvade',
            params: { card: self.name, enemy: e.name },
            provokes: false,
          },
        ),
      ),
)
nagging(
  '11129',
  (s, by) => did(s, by, 'fight'),
  'damage',
  (s, self, by) =>
    attackable(s, by)
      .filter((e) => !attackBlocked(s, by, e))
      .map((e) =>
        ability(
          self,
          1,
          [
            {
              type: 'BeginSkillTest',
              investigator: by,
              skill: 'combat',
              modifier: -2,
              difficulty: e.fight,
              kind: { type: 'fight', enemy: e.id, onSuccess: [discard(self)] },
            },
          ],
          {
            key: self.id + ':fight:' + e.id,
            label: 'ability.weaknessFight',
            params: { card: self.name, enemy: e.name },
            provokes: false,
          },
        ),
      ),
)

// "You must either put it into play in your threat area, or … shuffle it into your deck."
for (const [code, slot, kind] of [
  ['10135', 'hand', 'damage'],
  ['10136', 'body', 'damage'],
  ['10137', 'accessory', 'horror'],
  ['10138', 'arcane', 'horror'],
] as [string, SlotType, 'damage' | 'horror'][]) {
  registerPlayerCard({ code })
  registerTreachery({
    code,
    occupiesSlots: { [slot]: 1 },
    ...(kind === 'damage' ? { healthModifier: -1 } : { sanityModifier: -1 }),
    cannotDiscard: true,
    abilities: twoActions,
    revelation: (_s, by, self) =>
      ask(by, [
        {
          label: 'choice.toThreatArea',
          params: { card: self.name },
          then: [
            place(self, by),
            { type: 'CheckSlots', investigator: by },
            { type: 'CheckDefeat', investigator: by },
          ],
        },
        {
          label: kind === 'damage' ? 'choice.damageAndShuffle' : 'choice.horrorAndShuffle',
          params: { card: self.name },
          then: [
            take(by, kind === 'damage' ? 1 : 0, kind === 'horror' ? 1 : 0, code),
            { type: 'ShuffleTreacheryIntoDeck', treachery: self.id },
          ],
        },
      ]),
  })
}

// ----- Resolved when drawn
resolved('07039', () => [
  { type: 'AddChaosTokens', tokens: Array(5).fill('curse'), scenarioOnly: true },
])
registerPlayerCard({
  code: '51011',
  effect: (s, by, step, d) => {
    const { hand } = getInvestigator(s, by)
    const card = hand.at(-1)
    return step === 'purge' &&
      card &&
      hand.length > Number(d.before) &&
      !playerCardDef(card)?.weakness
      ? [{ type: 'RemoveCopiesFromGame', investigator: by, code: card }]
      : []
  },
})
registerTreachery({
  code: '51011',
  revelation: (s, by) => [
    { type: 'DrawCards', investigator: by, amount: 1 },
    continuation('51011', by, 'purge', { before: getInvestigator(s, by).hand.length }),
  ],
})
const replaced = (
  self: Treachery,
  investigator: string,
  to: string,
  zone: 'discard' | 'deckBottom',
): Message => ({
  type: 'ReplaceWeakness',
  investigator,
  from: self.code,
  to,
  zone,
  treachery: self.id,
})
/** Doomed and Accursed Fate: recorded the first time, replaced the second one. */
const omen = (code: string, horror: number, note: string, to: string) =>
  resolved(code, (s, by, self) => [
    take(by, 0, horror, code),
    ...(s.campaignLog?.values[`${note}:${by}`]
      ? [replaced(self, by, to, 'deckBottom')]
      : [
          { type: 'RecordNote', note } as Message,
          { type: 'RecordNote', note: `${note}:${by}`, value: '1', hidden: true } as Message,
        ]),
  ])
omen('04040', 1, 'doomApproaches', '04041')
omen('04041', 2, 'hourIsNigh', '04042')
resolved('04042', (_s, by) => [
  { type: 'KillInvestigators', investigator: by },
  { type: 'DefeatInvestigator', investigator: by },
])
resolved('04039', (_s, by, self) => [
  take(by, 2, 2, '04039'),
  { type: 'PlaceDoom', amount: 1 },
  { type: 'CheckAgenda' },
  replaced(self, by, '04038', 'discard'),
])
const loseOr = (code: string, amount: number, otherwise: (self: Treachery) => Message) =>
  resolved(code, (s, by, self) => [
    getInvestigator(s, by).resources >= amount
      ? { type: 'LoseResources', investigator: by, amount }
      : otherwise(self),
  ])
loseOr('53013', 5, (t) => replaced(t, t.owner!, '53014', 'discard'))
loseOr('53014', 7, (t) => replaced(t, t.owner!, '53015', 'discard'))
loseOr('53015', 10, (t) => ({ type: 'DriveInvestigatorInsane', investigator: t.owner! }))

registerPlayerCard({ code: '07040' })
registerTreachery({
  code: '07040',
  revelation: (s, by, self) => {
    const agenda = s.agendas[s.agendaIndex]?.code
    return [
      {
        type: 'PlaceTreachery',
        treachery: self.id,
        placement: { type: 'agenda', ...(agenda ? { code: agenda } : {}) },
      },
      {
        type: 'SealToken',
        investigator: by,
        code: '07040',
        token: 'elderSign',
        holder: { type: 'treachery', id: self.id },
      },
    ]
  },
  // It leaves play with the agenda it is attached to.
  persistsWhile: (s, self) =>
    self.placement.type !== 'agenda' ||
    !self.placement.code ||
    self.placement.code === s.agendas[s.agendaIndex]?.code,
})

// ----- Unspeakable Oath (Hidden)
const oath = (code: string, b: Pick<TreacheryBehavior, 'reactions' | 'abilities'>) => {
  registerPlayerCard({ code })
  registerTreachery({
    code,
    ...b,
    revelation: (_s, by, self) => [place(self, by, true)],
    whenGameEnds: (_s, self) =>
      self.owner ? [{ type: 'EarnExperience', investigator: self.owner, amount: -2 }] : [],
  })
}
const forsworn = (self: Treachery) => [
  {
    key: self.id + ':oath',
    investigator: self.owner!,
    label: 'ability.discardTreachery',
    params: { card: self.name },
    then: [discard(self)],
  },
]
oath('52011', {
  reactions: (_s, t, self) =>
    t.type === 'afterEnemyDamaged' && t.by === self.owner && (t.excess ?? 0) > 0
      ? forsworn(self)
      : [],
})
oath('52012', {
  reactions: (s, t, self) =>
    t.type === 'afterSkillTest' &&
    t.kind === 'investigate' &&
    t.succeeded &&
    t.investigator === self.owner &&
    !!t.location &&
    s.locations[t.location]?.clues === 0
      ? forsworn(self)
      : [],
})
oath('52013', {
  abilities: (s, self, by) => {
    const here = getInvestigator(s, by).location
    return by !== self.owner || here === null
      ? []
      : enemiesAt(s, here)
          .filter((e) => e.exhausted && !e.engagedWith && !e.cannotBeEvaded && !e.hasNoStats)
          .map((e) =>
            ability(
              self,
              1,
              [
                {
                  type: 'BeginSkillTest',
                  investigator: by,
                  skill: 'agility',
                  difficulty: e.evade,
                  kind: { type: 'evade', enemy: e.id, onSuccess: [discard(self)] },
                },
              ],
              {
                key: self.id + ':evade:' + e.id,
                label: 'ability.weaknessEvade',
                params: { card: self.name, enemy: e.name },
                provokes: false,
              },
            ),
          )
  },
})

// ----- Cards that stay in hand
registerPlayerCard({
  code: '04038',
  play: (s, by) => {
    const here = getInvestigator(s, by).location
    return ask(
      by,
      s.investigators
        .filter((i) => !i.eliminated && i.location === here)
        .map((i) => ({
          label: 'choice.investigator',
          params: { name: i.name },
          target: { type: 'investigator' as const, id: i.id },
          then: [take(i.id, 2, 0, '04038')],
        })),
    )
  },
  whenGameEndsInHand: (_s, by) => [
    { type: 'ReplaceWeakness', investigator: by, from: '04038', to: '04039' },
  ],
})
registerPlayerCard({ code: '05042', staysInOpeningHand: true, blocksCommitsInHand: true })
registerPlayerCard({ code: '54015', staysInOpeningHand: true, blocksOtherAssetsInHand: true })
registerPlayerCard({
  code: '09125',
  canPlay: (s, by) =>
    getInvestigator(s, by).hand.filter((c) => !playerCardDef(c)?.weakness).length >= 4,
  additionalPlayCosts: (_s, by) => [{ type: 'ChooseDiscardFromHand', investigator: by, amount: 4 }],
  play: () => [],
  handForced: (_s, t, by) =>
    t.type === 'turnEnds' && t.investigator === by ? [take(by, 0, 1, '09125')] : [],
})
registerPlayerCard({
  code: '09126',
  playVariants: (s, by, paid) => {
    const spare = getInvestigator(s, by).actionsRemaining - (paid ? 0 : 1)
    return [0, 1, 2]
      .filter((n) => n <= Math.max(0, spare))
      .map((n) => ({ id: n, cost: -5 * n, label: 'choice.payYourDue' + n }))
  },
  play: (_s, by, _x, _discard, _cost, extra = 0) =>
    extra > 0 ? [{ type: 'LoseActions', investigator: by, amount: extra }] : [],
  handForced: (_s, t, by) =>
    t.type === 'turnEnds' && t.investigator === by ? [take(by, 1, 0, '09126')] : [],
})
registerPlayerCard({
  code: '09128',
  committedIconLoss: 1,
  canPlay: (s, by) => {
    const i = getInvestigator(s, by)
    // While it is being played it has already left the hand and been paid for.
    return i.hand.every((c) => c === '09128') && i.hand.length <= 1 && i.resources === 1
  },
  play: () => [],
})

// ----- Assets
registerPlayerCard({
  code: '53012',
  revelation: (_s, by) => [{ type: 'PutAssetIntoPlay', investigator: by, code: '53012' }],
  cannotLeavePlay: (_s, a) => a.damage < 1,
  abilities: (_s, a, by) =>
    by === a.owner
      ? [
          {
            key: a.id + ':damage',
            label: 'ability.dendromorphosis',
            target: { type: 'asset', id: a.id },
            actions: 0,
            provokes: false,
            costs: [take(by, 1, 0, '53012', true)],
            then: [{ type: 'DamageAsset', asset: a.id, damage: 1, horror: 0 }],
          },
        ]
      : [],
})
registerPlayerCard({
  code: '06036',
  revelation: (_s, by) => [{ type: 'PutAssetIntoPlay', investigator: by, code: '06036' }],
  abilities: (s, a, by) => {
    const here = getInvestigator(s, by).location
    const others = s.investigators.filter(
      (i) => i.id !== by && !i.eliminated && here !== null && i.location === here,
    )
    if (by !== a.owner) return []
    const steal = (suffix: string, then: Message[], more: Partial<AbilityOption>) => ({
      key: a.id + ':' + suffix,
      label: 'ability.stealItem',
      actions: 1,
      provokes: true,
      then: [...then, { type: 'ShuffleAssetIntoDeck' as const, asset: a.id }],
      ...more,
    })
    return [
      ...others.flatMap((i) =>
        Object.values(s.assets)
          .filter(
            (x) =>
              x.owner === i.id &&
              assetTraits(x).includes('Item') &&
              x.id !== a.id &&
              !playerCardDef(x.code)?.weakness,
          )
          .map((x) =>
            steal(
              'item:' + x.id,
              [{ type: 'TransferAssets', transfers: [{ asset: x.id, to: by }] }],
              {
                params: { card: cardName(x.code), name: i.name },
                target: { type: 'asset', id: x.id },
              },
            ),
          ),
      ),
      ...others
        .filter((i) => i.resources > 0)
        .map((i) =>
          steal(
            'resources:' + i.id,
            [{ type: 'TransferResources', from: i.id, to: by, amount: Math.min(2, i.resources) }],
            {
              label: 'ability.stealResources',
              params: { name: i.name },
              target: { type: 'investigator', id: i.id },
            },
          ),
        ),
    ]
  },
  forced: (_s, t, a) =>
    t.type === 'turnEnds' && t.investigator === a.owner ? [take(a.owner, 0, 1, '06036')] : [],
})
registerPlayerCard({
  code: '02037',
  permanent: {},
  forced: (_s, t, a) =>
    t.type === 'beforeOpeningHand' && t.investigator === a.owner
      ? [{ type: 'LoseResources', investigator: a.owner, amount: 2 }]
      : [],
})
registerDamned()

// ----- Enemies
const enemy = (
  code: string,
  [fight, health, evade, damage, horror]: [number, number, number, number, number],
  card: Partial<EnemyCard>,
  behavior: Omit<EnemyBehavior, 'code'> = {},
) => {
  registerPlayerCard({
    code,
    enemy: {
      kind: 'enemy',
      code,
      name: cardName(code),
      traits: playerCardDef(code)?.traits ?? [],
      fight,
      health,
      evade,
      damage,
      horror,
      keywords: ['hunter'],
      ...card,
    },
  })
  registerEnemy({ code, ...behavior })
}
const bearer = { prey: { type: 'bearer', only: true } } as const
const farthest = (s: GameState, by: string): string[] => {
  const here = getInvestigator(s, by).location
  if (here === null) return []
  const all = [...distancesFrom(s, here, true)].filter(([id]) => s.locations[id])
  const far = Math.max(...all.map(([, n]) => n))
  return all.filter(([, n]) => n === far).map(([id]) => id)
}
enemy('01101', [4, 3, 3, 1, 0], bearer, {
  abilities: (s, self, by) =>
    getInvestigator(s, by).resources >= 4
      ? [
          {
            key: self.id + ':bribe',
            label: 'ability.bribeEnforcer',
            params: { enemy: self.name },
            target: { type: 'enemy', id: self.id },
            actions: 1,
            provokes: false,
            parley: true,
            costs: [{ type: 'SpendResources', investigator: by, amount: 4 }],
            then: [{ type: 'DiscardEnemy', enemy: self.id }],
          },
        ]
      : [],
})
enemy('01102', [2, 3, 3, 1, 0], bearer, {
  forced: (_s, t, self) =>
    t.type === 'afterEnemyAttack' && t.enemy === self.id
      ? [{ type: 'PlaceDoom', amount: 1 }, { type: 'CheckAgenda' }]
      : [],
})
enemy('01103', [3, 2, 2, 1, 0], bearer, {
  blanksInvestigator: (_s, self, i) => i.id === self.owner && i.location === self.location,
})
enemy('03042', [3, 2, 3, 1, 1], bearer, {
  spawn: farthest,
  wouldBeDefeated: (_s, self) => [{ type: 'ShuffleEnemyIntoDeck', enemy: self.id }],
})
enemy('06038', [2, 3, 2, 0, 2], bearer, {
  cannotBeHarmedBy: (_s, self, by) => by === self.owner,
})
enemy(
  '07038',
  [2, 2, 2, 1, 1],
  { keywords: ['aloof'] },
  {
    spawn: farthest,
    forced: (_s, t) =>
      t.type === 'enemyPhaseEnds'
        ? [{ type: 'AddChaosTokens', tokens: ['curse'], scenarioOnly: true }]
        : [],
  },
)
/** Weapon assets and Tactic events are the only way to attack or damage it. */
const armed = (code?: string) => {
  const def = code ? playerCardDef(code) : undefined
  return (
    (def?.type === 'asset' && def.traits.includes('Weapon')) ||
    (def?.type === 'event' && def.traits.includes('Tactic'))
  )
}
enemy(
  '09124',
  [3, 2, 1, 1, 0],
  {},
  {
    spawn: (s, by) => {
      const here = getInvestigator(s, by).location
      return here === null ? [] : getLocation(s, here).connections.filter((l) => s.locations[l])
    },
    canBeAttacked: (_s, _self, _by, source) => armed(source),
    damageTaken: (_s, _self, amount, source) => ({
      amount: armed(source.code) ? Math.max(0, amount - 1) : 0,
    }),
  },
)
const against = (s: GameState, self: Enemy) =>
  (s.skillTest?.kind.type === 'fight' || s.skillTest?.kind.type === 'evade') &&
  s.skillTest.kind.enemy === self.id
enemy(
  '09127',
  [2, 2, 2, 0, 1],
  {},
  {
    forced: (s, t, self) => {
      const key = self.id + ':extra'
      if (
        t.type !== 'afterRevealChaosToken' ||
        t.investigator !== s.skillTest?.investigator ||
        !against(s, self) ||
        s.skillTest.abilityCounts?.[key]
      )
        return []
      return [
        { type: 'MarkTestAbility', key },
        ...Array.from({ length: emptyArcaneSlots(s, t.investigator) }, (): Message => ({
          type: 'RevealChaosToken',
        })),
      ]
    },
  },
)

/** Each card module names its code; all of them are registered above. */
export function registerWeakness(code: string): void {
  if (!playerCardDef(code)) throw new Error('Unreviewed weakness ' + code)
}
