// RR: Customizable, Investigate, Evade, Discard, Fast, Max. Damning Testimony, Friends in Low
// Places, Honed Instinct.
import {
  cardSheet,
  enemyMaxHealth,
  getInvestigator,
  immuneToPlayerCards,
  investigationBlocked,
  playerCardDef,
  recordedChoices,
  shroudOf,
  type AbilityOption,
  type Choice,
  type GameState,
  type InvestigatorId,
  type LocationId,
  type Message,
  type Trigger,
} from '@lcg/engine'
import { event, exhaust, registerAdvancedCard } from '../advanced-tests/common'
import { playable, together } from '../borrowed-plays/common'
import { ask, cardName, continuation } from '../dunwich-pilot/effects'
import { elite, has, hereOf, list, owns, skip, type Data } from './common'

const TESTIMONY = '09059'
const testimony = (by: InvestigatorId, d: Data) => continuation(TESTIMONY, by, 'evidence', d)
registerAdvancedCard({
  code: TESTIMONY,
  ignoreLocalTriggersDuringInvestigation: (s, test) => {
    const self = test.source ? (s.assets[test.source] ?? test.sourceSnapshot) : undefined
    return !!self && has(self, 'searchWarrant')
  },
  abilities: (s, self, by) => {
    const here = hereOf(s, by)
    if (self.owner !== by || self.exhausted || here === null) return []
    const places = (enemy: LocationId): LocationId[] => [
      here,
      ...(has(self, 'surveil') && enemy !== here && s.locations[enemy]?.revealed ? [enemy] : []),
    ]
    return Object.values(s.enemies).flatMap((e) =>
      places(e.location)
        .filter((at) => s.locations[at]?.revealed && !investigationBlocked(s, at))
        .map((at): AbilityOption => ({
          key: self.id + ':investigate',
          label: at === here ? 'ability.testimony' : 'ability.testimonyThere',
          params: {
            card: cardName(TESTIMONY),
            enemy: e.name,
            location: s.locations[at]!.name,
          },
          target: { type: 'enemy', id: e.id },
          actions: 1,
          actionKind: 'investigate',
          provokes: true,
          costs: [exhaust(self)],
          then: [
            {
              type: 'BeginSkillTest',
              investigator: by,
              source: self.id,
              effectSource: TESTIMONY,
              skill: 'intellect',
              difficulty: shroudOf(s, at),
              ...(has(self, 'blackmail') ? { modifier: 2 } : {}),
              kind: {
                type: 'investigate',
                location: at,
                onSuccess: [testimony(by, { asset: self.id, enemy: e.id })],
              },
            },
          ],
        })),
    )
  },
  effect: (s, by, step, d) => {
    const self = s.assets[String(d.asset)],
      enemy = s.enemies[String(d.enemy)]
    if (step !== 'evidence' || !self || !enemy || self.uses < 1) return []
    const done = list(d.done)
    const pay = (key: string, amount: number, label: string, then: Message[]): Choice[] =>
      done.includes(key) || self.uses < amount
        ? []
        : [
            {
              label,
              params: { n: amount, enemy: enemy.name },
              then: [
                { type: 'SpendUses', asset: self.id, amount },
                ...then,
                testimony(by, { ...d, done: JSON.stringify([...done, key]) }),
              ],
            },
          ]
    const left = Math.max(1, enemyMaxHealth(s, enemy) - enemy.damageTaken)
    const choices = [
      ...((s.locations[enemy.location]?.clues ?? 0) > 0
        ? pay('clue', 1, 'choice.testimonyClue', [
            { type: 'DiscoverClues', investigator: by, amount: 1, location: enemy.location },
          ])
        : []),
      ...(has(self, 'extort') &&
      !enemy.cannotBeEvaded &&
      !immuneToPlayerCards(enemy) &&
      (!enemy.exhausted || enemy.engagedWith !== null)
        ? pay('extort', 1, 'choice.testimonyEvade', [{ type: 'EvadeEnemy', enemy: enemy.id, by }])
        : []),
      ...(has(self, 'expose') && !elite(enemy) && !immuneToPlayerCards(enemy)
        ? pay('expose', left, 'choice.testimonyDiscard', [
            { type: 'DiscardEnemy', enemy: enemy.id },
          ])
        : []),
    ]
    return choices.length ? ask(by, [...choices, skip], true) : []
  },
})

const FRIENDS = '09060'
const friends = (who: InvestigatorId, step: string, d: Data) => continuation(FRIENDS, who, step, d)
const wanted = (s: GameState, owner: string, code: string) => {
  const traits = playerCardDef(code)?.traits ?? []
  const chosen = recordedChoices(FRIENDS, cardSheet(s, owner, FRIENDS))
  const n = chosen.filter((t) => traits.includes(t)).length
  return { any: n > 0, all: n > 0 && n === chosen.length }
}
const without = (cards: string[], code: string) => {
  const at = cards.indexOf(code)
  return cards.filter((_, n) => n !== at)
}
registerAdvancedCard({
  code: FRIENDS,
  canPlay: (s, by) => getInvestigator(s, by).deck.length > 0 || owns(s, by, FRIENDS, 'helpful'),
  play: (s, by) => {
    const look = (who: InvestigatorId): Message => ({
      type: 'InspectDeck',
      investigator: who,
      count: owns(s, by, FRIENDS, 'experienced') ? 9 : 6,
      then: {
        type: 'PlayerCardEffect',
        code: FRIENDS,
        investigator: who,
        step: 'offer',
        data: { owner: by },
      },
    })
    const others = together(s, by).filter((i) => i.deck.length > 0)
    return owns(s, by, FRIENDS, 'helpful') && others.some((i) => i.id !== by)
      ? ask(
          by,
          others.map((i) => ({
            label: 'choice.investigator',
            params: { name: i.name },
            target: { type: 'investigator', id: i.id },
            then: [look(i.id)],
          })),
          true,
        )
      : [look(by)]
  },
  effect: (s, who, step, d) => {
    const owner = String(d.owner)
    const cards = list(d.cards),
      taken = list(d.taken),
      stack = list(d.stack)
    const next = (to: string, change: Data) => friends(who, to, { ...d, ...change })
    if (step === 'offer') {
      const free = owns(s, owner, FRIENDS, 'versatile') && !d.free
      const add = (code: string, paid: boolean): Choice => ({
        label: paid ? 'choice.friendsPay' : 'choice.friendsFree',
        params: { card: cardName(code) },
        previewCard: code,
        then: [
          ...(paid ? [{ type: 'SpendResources' as const, investigator: who, amount: 1 }] : []),
          { type: 'MoveInspectedCard', investigator: who, card: code, to: 'hand' },
          ...(owns(s, owner, FRIENDS, 'bolstering')
            ? [{ type: 'GrantPhaseWildIcon' as const, investigator: who, card: code }]
            : []),
          next('offer', {
            cards: JSON.stringify(without(cards, code)),
            taken: JSON.stringify([...taken, code]),
            ...(paid ? {} : { free: true }),
          }),
        ],
      })
      const different = [...new Set(cards)]
      return [
        {
          type: 'Ask',
          investigator: who,
          question: {
            kind: 'chooseOne',
            alwaysAsk: true,
            prompt: 'prompt.friendsLook',
            promptParams: { cards: cards.map(cardName).join(', ') || '—' },
            choices: [
              ...(free ? different.filter((c) => wanted(s, owner, c).all) : []).map((c) =>
                add(c, false),
              ),
              ...(getInvestigator(s, who).resources > 0
                ? different.filter((c) => wanted(s, owner, c).any)
                : []
              ).map((c) => add(c, true)),
              { label: 'choice.friendsDone', then: [next('rest', {})] },
            ],
          },
        },
      ]
    }
    const after = owns(s, owner, FRIENDS, 'swift') && taken.length ? [next('swift', {})] : []
    if (step === 'rest') {
      const shuffle: Message[] = [
        { type: 'ReturnInspectedCards', investigator: who, top: cards, bottom: [] },
        { type: 'ShuffleDeck', investigator: who },
        ...after,
      ]
      return owns(s, owner, FRIENDS, 'clever') && cards.length
        ? ask(
            who,
            [
              { label: 'choice.friendsShuffle', then: shuffle },
              { label: 'choice.friendsOrder', then: [next('order', {})] },
            ],
            true,
          )
        : shuffle
    }
    if (step === 'order')
      return cards.length
        ? ask(
            who,
            [...new Set(cards)].map((c) => ({
              label: 'choice.friendsNext',
              params: { card: cardName(c), n: stack.length + 1 },
              previewCard: c,
              then: [
                next('order', {
                  cards: JSON.stringify(without(cards, c)),
                  stack: JSON.stringify([...stack, c]),
                }),
              ],
            })),
          )
        : [{ type: 'ReturnInspectedCards', investigator: who, top: stack, bottom: [] }, ...after]
    if (step !== 'swift') return []
    const hand = getInvestigator(s, who).hand
    const options = [...new Set(taken)].filter((c) => hand.includes(c) && playable(s, who, c))
    return options.length
      ? ask(
          who,
          [
            ...options.map((c): Choice => ({
              label: 'ability.playCard',
              params: { card: cardName(c) },
              target: { type: 'hand', code: c },
              then: [
                { type: 'PlayCard', investigator: who, code: c, byEffect: true, from: 'hand' },
              ],
            })),
            skip,
          ],
          true,
        )
      : []
  },
})

const INSTINCT = '09061'
const provoked = (s: GameState, t: Trigger, by: InvestigatorId): boolean => {
  const may = (option: string) => owns(s, by, INSTINCT, option)
  switch (t.type) {
    case 'agendaAdvances':
    case 'actAdvances':
      return true
    case 'afterSkillTest':
      return t.investigator === by && t.succeeded && t.margin >= 3
    case 'afterTakeDamage':
      return t.investigator === by && t.damage + t.horror > 0 && may('reflexResponse')
    case 'afterRevealLocation':
    case 'afterPutLocation':
      return may('situationalAwareness')
    case 'afterEngage':
      return t.investigator === by && may('killerInstinct')
    case 'treacheryEntersThreatArea':
      return t.investigator === by && may('gutReaction')
    case 'afterPlayAsset':
      return t.investigator === by && may('muscleMemory')
    default:
      return false
  }
}
registerAdvancedCard({
  code: INSTINCT,
  canPlay: () => false,
  play: () => [],
  handReactions: (s, t, by) => {
    if (!provoked(s, t, by)) return []
    const action: Message = {
      type: 'TakeImmediateAction',
      investigator: by,
      ...(owns(s, by, INSTINCT, 'sharpenedTalent') ? { rule: { skillBonus: 2 } } : {}),
    }
    // Inside a skill test the action waits until that test has ended.
    const take = (n: number): Message => ({
      type: 'AfterCurrentSkillTest',
      then: Array.from({ length: n }, () => action),
    })
    const effect = owns(s, by, INSTINCT, 'forceOfHabit')
      ? ask(
          by,
          [
            { label: 'choice.instinctOne', then: [take(1)] },
            {
              label: 'choice.instinctTwo',
              then: [
                {
                  type: 'RemoveFromDiscard',
                  investigator: by,
                  code: INSTINCT,
                  playedEvent: true,
                },
                take(2),
              ],
            },
          ],
          true,
        )
      : [take(1)]
    return event(INSTINCT, by, effect).map((o) => ({ ...o, limit: { per: 'round', group: true } }))
  },
})
