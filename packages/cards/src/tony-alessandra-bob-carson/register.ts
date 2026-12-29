// RR: Additional Actions, Parley, Ownership and Control, Costs, Attach To, Weaknesses, Limits.
import {
  assetTraits,
  canPlayByEffect,
  cardCost,
  distancesFrom,
  enemiesAt,
  engagedEnemies,
  enemyMaxHealth,
  getInvestigator,
  getLocation,
  immuneToPlayerCards,
  investigationBlocked,
  isFightAction,
  limitTitleReached,
  playerCardBehavior,
  playerCardDef,
  registerEnemy,
  registerInvestigator,
  registerTreachery,
  shroudOf,
  traitActionAvailable,
  turnStartedAt,
  updateInvestigator,
  type AbilityOption,
  type Asset,
  type Enemy,
  type EnemyCard,
  type GameState,
  type Message,
} from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  mayParticipate,
  registerAdvancedCard as registerPlayerCard,
} from '../advanced-tests/common'
import { attackable } from '../dunwich-pilot/effects'
import { canGrant } from '../extra-actions/register'

const owned = (s: GameState, by: string) => Object.values(s.assets).filter((a) => a.owner === by)
const elite = (e: Enemy) => !!e.traits?.includes('Elite')
const isItem = (code: string) =>
  playerCardDef(code)?.type === 'asset' && !!playerCardDef(code)!.traits.includes('Item')
/** Other investigators at the same location. */
const companions = (s: GameState, by: string) => {
  const here = getInvestigator(s, by).location
  return here === null
    ? []
    : s.investigators.filter((i) => i.id !== by && !i.eliminated && i.location === here)
}
const horror = (by: string, n: number, code: string): Message => ({
  type: 'TakeDamage',
  investigator: by,
  damage: 0,
  horror: n,
  source: cardName(code),
})

// ----- Tony Morgan
const CONTRACTS = '06010'
const COLT = '06011'
const contracts = (s: GameState, by: string) => owned(s, by).find((a) => a.code === CONTRACTS)
const bounty = (s: GameState, enemy: string) => (s.enemies[enemy]?.bounties ?? 0) > 0
const addBounty = (s: GameState, by: string): Message[] => {
  const card = contracts(s, by)
  return card ? [{ type: 'AddUses', asset: card.id, amount: 1 }] : []
}
/** Its target is chosen later: the action only counts if every possible target has a bounty. */
const everyTarget = (s: GameState, by: string) => {
  const all = attackable(s, by)
  return all.length > 0 && all.every((e) => bounty(s, e.id))
}

function registerTony(code: string): boolean {
  if (code === '06003') {
    registerInvestigator({
      code,
      traitAction: {
        active: () => true,
        fits: {
          action: (s, i, a) =>
            a.kind === 'fight' || a.kind === 'engage'
              ? bounty(s, a.enemy)
              : isFightAction(a) && everyTarget(s, i.id),
          ability: (s, i, a) => {
            const test = a.then.find((m) => m.type === 'BeginSkillTest')
            const fight = test?.type === 'BeginSkillTest' && test.kind.type === 'fight'
            if (!fight && a.actionKind !== 'fight' && a.actionKind !== 'engage') return false
            if (test?.type === 'BeginSkillTest' && test.kind.type === 'fight')
              return bounty(s, test.kind.enemy)
            return a.target?.type === 'enemy' ? bounty(s, a.target.id) : everyTarget(s, i.id)
          },
        },
      },
      elderSign: (s, i) => ({ modifier: 2, immediate: addBounty(s, i.id) }),
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === CONTRACTS) {
    registerPlayerCard({
      code,
      permanent: {},
      reactions: (s, t, a) => {
        const e = t.type === 'enemySpawned' ? s.enemies[t.enemy] : undefined
        const most = e
          ? Math.min(3, a.uses, enemyMaxHealth(s, e) - e.damageTaken - (e.bounties ?? 0))
          : 0
        return e && most > 0
          ? [
              {
                key: a.id + ':bounty:' + e.id,
                investigator: a.owner,
                label: 'ability.placeBounties',
                params: { enemy: e.name },
                target: { type: 'enemy', id: e.id },
                then: ask(
                  a.owner,
                  Array.from({ length: most }, (_, n) => ({
                    label: 'choice.bounties',
                    params: { n: n + 1 },
                    then: [
                      { type: 'RemoveUses' as const, asset: a.id, amount: n + 1 },
                      { type: 'PlaceBounties' as const, enemy: e.id, amount: n + 1 },
                    ],
                  })),
                  true,
                ),
              },
            ]
          : []
      },
      forced: (_s, t, a) =>
        t.type === 'enemyDefeated' && t.by === a.owner && (t.enemy.bounties ?? 0) > 0
          ? [{ type: 'GainResources', investigator: a.owner, amount: t.enemy.bounties! }]
          : [],
    })
    return true
  }
  if (code === COLT) {
    registerPlayerCard({
      code,
      reactions: (s, t, a) =>
        t.type === 'afterPlayAsset' &&
        t.asset === a.id &&
        t.investigator === a.owner &&
        canPlayByEffect(s, a.owner, COLT, 'hand', true)
          ? [
              {
                key: a.id + ':another',
                investigator: a.owner,
                label: 'ability.playCard',
                params: { card: cardName(COLT) },
                target: { type: 'hand', code: COLT },
                then: [
                  {
                    type: 'PlayCard',
                    investigator: a.owner,
                    code: COLT,
                    from: 'hand',
                    byEffect: true,
                    noCost: true,
                  },
                ],
              },
            ]
          : [],
      abilities: (s, a, by) =>
        a.uses < 1 || by !== a.owner
          ? []
          : attackable(s, by).map((e): AbilityOption => ({
              key: a.id + ':fight',
              label: 'ability.fightWith',
              params: { card: cardName(COLT), enemy: e.name },
              target: { type: 'enemy', id: e.id },
              actions: 1,
              provokes: false,
              costs: [{ type: 'SpendUses', asset: a.id, amount: 1 }],
              then: [
                {
                  type: 'BeginSkillTest',
                  investigator: by,
                  source: a.id,
                  skill: 'combat',
                  modifier: s.enemies[e.id]?.bounties ?? 0,
                  difficulty: e.fight,
                  kind: {
                    type: 'fight',
                    enemy: e.id,
                    extraDamage: 1,
                    onSuccess: bounty(s, e.id)
                      ? [{ type: 'IfEnemyDefeated', enemy: e.id, then: addBounty(s, by) }]
                      : [],
                  },
                },
              ],
            })),
    })
    return true
  }
  if (code === '06012') {
    registerPlayerCard({ code, enemy: QUARRY })
    registerEnemy({
      code,
      spawn: (s, by) => {
        const here = getInvestigator(s, by).location
        if (here === null) return []
        const all = [...distancesFrom(s, here, true)].filter(([id]) => s.locations[id])
        const far = Math.max(...all.map(([, d]) => d))
        return all.filter(([, d]) => d === far).map(([id]) => id)
      },
      forced: (_s, t, self) =>
        t.type === 'enemySpawned' && t.enemy === self.id
          ? [
              { type: 'PlaceDoomOnEnemy', enemy: self.id, amount: 1 },
              { type: 'PlaceBounties', enemy: self.id, amount: 1 },
            ]
          : [],
    })
    return true
  }
  return false
}
const QUARRY: EnemyCard = {
  kind: 'enemy',
  code: '06012',
  name: cardName('06012'),
  traits: ['Humanoid', 'Monster', 'Deep One'],
  fight: 4,
  health: 3,
  evade: 1,
  damage: 1,
  horror: 2,
  keywords: ['aloof'],
}

// ----- Alessandra Zorzi
const ZAMACONA: EnemyCard = {
  kind: 'enemy',
  code: '10011',
  name: cardName('10011'),
  traits: ['Humanoid', 'Criminal'],
  fight: 3,
  health: 3,
  evade: 3,
  damage: 1,
  horror: 0,
  keywords: ['elusive'],
}

function registerAlessandra(code: string): boolean {
  if (code === '10009') {
    registerInvestigator({
      code,
      traitAction: {
        active: () => true,
        fits: {
          action: (_s, _i, a) => a.kind === 'play' && !!playerCardBehavior(a.as ?? a.card)?.parley,
          ability: (_s, _i, a) => !!a.parley,
        },
      },
      elderSign: (s, i) => {
        const here = i.location
        const near =
          here === null
            ? []
            : [here, ...getLocation(s, here).connections.filter((l) => s.locations[l]?.revealed)]
        const targets = near
          .flatMap((l) => enemiesAt(s, l))
          .filter((e) => !elite(e) && !e.cannotBeEvaded && !e.hasNoStats && !e.global)
        return {
          modifier: 2,
          onSuccess: ask(
            i.id,
            targets.map((e) => ({
              label: 'choice.enemy',
              params: { enemy: e.name },
              target: { type: 'enemy' as const, id: e.id },
              then: [{ type: 'EvadeEnemy' as const, enemy: e.id, by: i.id }],
            })),
          ),
        }
      },
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === '10010') {
    const targets = (s: GameState, by: string) => {
      const here = getInvestigator(s, by).location
      return here === null
        ? []
        : enemiesAt(s, here).filter((e) => !elite(e) && !immuneToPlayerCards(e))
    }
    registerPlayerCard({
      code,
      canPlay: (s, by) => targets(s, by).length > 0,
      play: (s, by) =>
        ask(
          by,
          targets(s, by).map((e) => ({
            label: 'choice.enemy',
            params: { enemy: e.name },
            target: { type: 'enemy' as const, id: e.id },
            then: [
              {
                type: 'AttachPlayerCardToEnemy' as const,
                investigator: by,
                code,
                enemy: e.id,
              },
            ],
          })),
        ),
    })
    registerTreachery({
      code,
      revelation: () => [],
      abilitiesFrom: () => true,
      forced: (s, t, self) =>
        t.type === 'afterSkillTest' &&
        !t.succeeded &&
        s.skillTest?.tags?.includes('beguile:' + self.id)
          ? [{ type: 'DiscardTreachery', treachery: self.id }]
          : [],
      abilities: (s, self, by) => {
        const e = self.placement.type === 'enemy' ? s.enemies[self.placement.enemy] : undefined
        const at = e && s.locations[e.location]
        if (!e || !at || self.owner !== by || !mayParticipate(s, by)) return []
        const tags = ['parley', 'beguile:' + self.id]
        // RR "As if": the investigator does not move to that location.
        const there = (then: Message[]): Message[] =>
          getInvestigator(s, by).location === at.id
            ? then
            : [{ type: 'AsIfAt', investigator: by, location: at.id, then }]
        const base = {
          actions: 1,
          provokes: false,
          parley: true,
          target: { type: 'enemy' as const, id: e.id },
        }
        return [
          ...at.connections
            .filter((l) => s.locations[l]?.revealed)
            .map((l): AbilityOption => ({
              ...base,
              key: self.id + ':move:' + l,
              label: 'ability.beguileMove',
              params: { enemy: e.name, location: getLocation(s, l).name },
              then: [{ type: 'MoveEnemy', enemy: e.id, location: l }],
            })),
          ...(at.revealed && !investigationBlocked(s, at.id)
            ? [
                {
                  ...base,
                  key: self.id + ':investigate',
                  label: 'ability.beguileInvestigate',
                  params: { location: at.name },
                  then: there([
                    {
                      type: 'BeginSkillTest',
                      basicAction: true,
                      investigator: by,
                      skill: 'intellect',
                      difficulty: shroudOf(s, at.id),
                      kind: { type: 'investigate', location: at.id },
                      tags,
                    },
                  ]),
                },
              ]
            : []),
          // RR Evade: only an enemy engaged with that investigator.
          ...engagedEnemies(s, by)
            .filter((x) => x.location === at.id && !x.cannotBeEvaded)
            .map((x): AbilityOption => ({
              ...base,
              key: self.id + ':evade:' + x.id,
              label: 'ability.beguileEvade',
              params: { enemy: x.name },
              then: there([
                {
                  type: 'BeginSkillTest',
                  basicAction: true,
                  investigator: by,
                  skill: 'agility',
                  difficulty: x.evade,
                  kind: { type: 'evade', enemy: x.id },
                  tags,
                },
              ]),
            })),
        ]
      },
    })
    return true
  }
  if (code === '10011') {
    registerPlayerCard({ code, enemy: ZAMACONA })
    registerEnemy({
      code,
      spawn: (s, by) => {
        const here = getInvestigator(s, by).location
        if (here === null) return []
        const empty = [...distancesFrom(s, here, true)].filter(
          ([id]) =>
            s.locations[id] &&
            !s.investigators.some((i) => !i.eliminated && i.location === id) &&
            !Object.values(s.enemies).some((e) => e.location === id),
        )
        // "If able": otherwise it spawns engaged with whoever drew it.
        if (!empty.length) return [here]
        const near = Math.min(...empty.map(([, d]) => d))
        return empty.filter(([, d]) => d === near).map(([id]) => id)
      },
      cannotParley: (_s, self, by) => self.owner === by,
      forced: (_s, t, self) =>
        t.type === 'afterParley' && t.firstThisRound && t.investigator === self.owner
          ? [{ type: 'PlaceDoomOnEnemy', enemy: self.id, amount: 1 }]
          : [],
    })
    return true
  }
  return false
}

// ----- Bob Jenkins
const BOB = '08016'
/** The state as if that card were in Bob's hand, with both investigators' resources. */
const shared = (s: GameState, by: string, from: string, card: string) =>
  updateInvestigator(s, by, (i) => ({
    ...i,
    hand: [card, ...i.hand],
    resources: i.resources + getInvestigator(s, from).resources,
  }))
const offers = (s: GameState, by: string, from: string) =>
  companions(s, by).some((i) => i.id === from)
    ? [...new Set(getInvestigator(s, from).hand)].filter(
        (card) =>
          isItem(card) &&
          !limitTitleReached(s, from, card) &&
          canPlayByEffect(shared(s, by, from, card), by, card, 'hand'),
      )
    : []

function registerBob(code: string): boolean {
  if (code === BOB) {
    registerInvestigator({
      code,
      traitAction: {
        active: () => true,
        fits: {
          action: (s, i, a) => a.kind === 'play' && isItem(a.card) && i.hand.includes(a.card),
          ability: (_s, _i, a) => a.key === BOB + ':play',
        },
      },
      abilities: (s, i, by) =>
        by === i.id &&
        !s.immediateActions?.length &&
        traitActionAvailable(s, by) &&
        mayParticipate(s, by)
          ? companions(s, by).map((other): AbilityOption => ({
              key: BOB + ':ask:' + other.id,
              label: 'ability.bobAsk',
              params: { name: other.name },
              target: { type: 'investigator', id: other.id },
              actions: 0,
              provokes: false,
              // Only its owner may reveal the Item assets in a hand.
              then: ask(
                other.id,
                [
                  {
                    label: 'choice.bobReveal',
                    params: { name: i.name },
                    then: [continuation(BOB, by, 'offer', { from: other.id })],
                  },
                  { label: 'choice.skip', then: [] },
                ],
                true,
              ),
            }))
          : [],
      elderSign: (s, i) => ({
        modifier: owned(s, i.id).filter((a) => assetTraits(a).includes('Item')).length,
      }),
    })
    registerPlayerCard({
      code,
      effect: (s, by, step, d) => {
        const from = String(d.from)
        if (step === 'offer')
          return ask(
            by,
            [
              ...offers(s, by, from).map((card) => ({
                label: 'choice.bobPlay',
                params: { card: cardName(card), name: getInvestigator(s, from).name },
                then: [
                  {
                    type: 'UseAbility' as const,
                    investigator: by,
                    key: BOB + ':play',
                    actions: 1,
                    actionKind: 'play' as const,
                    provokes: true,
                    then: [continuation(BOB, by, 'pay', { from, card })],
                  },
                ],
              })),
              { label: 'choice.skip', then: [] },
            ],
            true,
          )
        const card = String(d.card)
        if (step !== 'pay' || !offers(s, by, from).includes(card)) return []
        const cost = cardCost(shared(s, by, from, card), by, card, 0, 0, 'hand', false)
        const helper = getInvestigator(s, from)
        const least = Math.max(0, cost - getInvestigator(s, by).resources)
        const most = Math.min(cost, helper.resources)
        const play = (n: number): Message[] => [
          ...(n > 0 ? [{ type: 'SpendResources' as const, investigator: from, amount: n }] : []),
          {
            type: 'PlayCard',
            investigator: by,
            code: card,
            discount: n,
            controller: from,
            borrowed: { owner: from, zone: 'hand' },
          },
        ]
        if (most <= least) return play(Math.min(least, most))
        return ask(
          from,
          Array.from({ length: most - least + 1 }, (_, n) => ({
            label: 'choice.bobPay',
            params: { n: least + n, card: cardName(card) },
            then: play(least + n),
          })),
          true,
        )
      },
    })
    return true
  }
  if (code === '08017') {
    registerPlayerCard({
      code,
      playedCardCostModifier: (_s, _a, card) => (isItem(card) ? -1 : 0),
      choosesController: (s: GameState, a: Asset, card: string) =>
        isItem(card) && mayParticipate(s, a.owner)
          ? [getInvestigator(s, a.owner), ...companions(s, a.owner)]
              .filter((i) => !limitTitleReached(s, i.id, card))
              .map((i) => i.id)
          : [],
    })
    return true
  }
  if (code === '08018') {
    registerPlayerCard({ code })
    registerTreachery({
      code,
      revelation: (s, by) => {
        const n = getInvestigator(s, by).resources
        return [horror(by, 1 + [10, 5, 0].filter((limit) => n <= limit).length, code)]
      },
    })
    return true
  }
  return false
}

// ----- Carson Sinclair
const CARSON = '09001'
function registerCarson(code: string): boolean {
  if (code === CARSON) {
    registerInvestigator({
      code,
      traitAction: {
        active: () => true,
        fits: { ability: (_s, _i, a) => a.key.startsWith(CARSON + ':') },
      },
      abilities: (s, i, by) =>
        by === i.id
          ? companions(s, by)
              .filter((other) => canGrant(s, other.id, {}))
              .map((other): AbilityOption => ({
                key: CARSON + ':' + other.id,
                label: 'ability.carsonAction',
                params: { name: other.name },
                target: { type: 'investigator', id: other.id },
                actions: 1,
                provokes: true,
                limit: { per: 'round' },
                then: [{ type: 'TakeImmediateAction', investigator: other.id }],
              }))
          : [],
      reactions: (s, t, i) =>
        t.type === 'afterRevealStep' &&
        t.investigator !== i.id &&
        s.skillTest?.tokens.includes('elderSign') &&
        companions(s, i.id).some((o) => o.id === t.investigator) &&
        mayParticipate(s, i.id)
          ? [
              {
                key: CARSON + ':elder',
                investigator: i.id,
                label: 'ability.drawCard',
                params: { card: cardName(CARSON) },
                then: [{ type: 'DrawCards', investigator: i.id, amount: 1 }],
              },
            ]
          : [],
      elderSign: (_s, i) => ({
        modifier: 0,
        immediate: [{ type: 'DrawCards', investigator: i.id, amount: 1 }],
      }),
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === '09002') {
    registerPlayerCard({
      code,
      canCommit: (_s, t, by) => t.investigator !== by,
      afterCommittedTest: (_s, t, success, by) => [
        { type: 'DrawCards', investigator: success ? t.investigator : by, amount: 1 },
      ],
    })
    return true
  }
  if (code === '09003') {
    registerPlayerCard({ code })
    registerTreachery({
      code,
      revelation: (_s, by, t) => [
        {
          type: 'PlaceTreachery',
          treachery: t.id,
          placement: { type: 'threatArea', investigator: by },
        },
      ],
      forced: (s, t, self) =>
        t.type === 'turnEnds' &&
        self.placement.type === 'threatArea' &&
        self.placement.investigator === t.investigator &&
        getInvestigator(s, t.investigator).helpedAtTurn !== turnStartedAt(s)
          ? [
              horror(t.investigator, 1, code),
              { type: 'ShuffleTreacheryIntoDeck', treachery: self.id },
            ]
          : [],
    })
    return true
  }
  return false
}

export function registerProfileCard(code: string): void {
  if (![registerTony, registerAlessandra, registerBob, registerCarson].some((f) => f(code)))
    throw new Error('Unreviewed investigator card ' + code)
}
