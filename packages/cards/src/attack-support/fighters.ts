// RR: Costs, Activate, Play, Slots, Victory Display, Fight, Defeated.
import {
  attackBlocked,
  emptySlots,
  getInvestigator,
  type Choice,
  type GameState,
} from '@lcg/engine'
import { ask, cardName, continuation, registerAdvancedCard } from '../advanced-tests/common'
import { basicTest, targets, type BasicEvent } from '../basic-events/register'
import { card, outside, playable, playFrom, skip, unique } from '../borrowed-plays/common'
import { isFight, sidearm } from './common'

// While the ability of a card outside of play is considered, no other one is lent.
const armed = (s: GameState, by: string) =>
  Object.values(s.assets).some((a) => a.virtual)
    ? []
    : unique(getInvestigator(s, by).hand).filter(
        (code) => sidearm(code) && outside(s, by, code, true, [], isFight).length > 0,
      )
const beatCop = {
  skillModifier: (_s: GameState, _a: unknown, t: { skill: string }) =>
    t.skill === 'combat' ? 1 : 0,
}

const ROBERT = '11051'
registerAdvancedCard({
  code: ROBERT,
  ...beatCop,
  abilities: (s, a, by) =>
    a.exhausted
      ? []
      : armed(s, by).map((code) => ({
          key: a.id + ':draw:' + code,
          label: 'ability.discardToFight',
          params: { card: cardName(ROBERT), asset: cardName(code) },
          actions: 1,
          provokes: false,
          costs: [
            { type: 'DiscardFromHand', investigator: by, card: code },
            { type: 'ExhaustAsset', asset: a.id },
          ],
          then: [continuation(ROBERT, by, 'fight', { item: code })],
        })),
  effect: (s, by, step, d) =>
    step === 'fight' ? ask(by, outside(s, by, String(d.item), true, [], isFight)) : [],
})

const VETERAN = '11062'
registerAdvancedCard({
  code: VETERAN,
  ...beatCop,
  fastOptions: (s, a) =>
    a.exhausted || s.skillTest || !armed(s, a.owner).length
      ? []
      : [
          {
            key: a.id + ':reveal',
            investigator: a.owner,
            label: 'ability.revealToFight',
            params: { card: cardName(VETERAN) },
            target: { type: 'asset', id: a.id },
            then: [{ type: 'ExhaustAsset', asset: a.id }, continuation(VETERAN, a.owner, 'reveal')],
          },
        ],
  effect: (s, by, step, d) => {
    const code = String(d.item)
    if (step === 'reveal')
      return ask(
        by,
        armed(s, by).map((c) =>
          card('choice.revealCard', c, [continuation(VETERAN, by, 'fight', { item: c })]),
        ),
      )
    if (step === 'fight')
      return ask(
        by,
        outside(s, by, code, true, [continuation(VETERAN, by, 'after', { item: code })], isFight),
      )
    if (step !== 'after' || !getInvestigator(s, by).hand.includes(code)) return []
    return ask(
      by,
      [
        card('choice.discardToDraw', code, [
          { type: 'DiscardFromHand', investigator: by, card: code },
          { type: 'DrawCards', investigator: by, amount: 1 },
        ]),
        ...(playable(s, by, code)
          ? [card('choice.playTheirCard', code, [playFrom(by, code, by, 'hand')])]
          : []),
        skip,
      ],
      true,
    )
  },
})

const BLOOD = '11114'
const blood = (n: number, skill: 'combat' | 'willpower'): BasicEvent => ({
  action: 'fight',
  skill,
  modifier: 2 * n,
  extraDamage: n,
  tags: ['spell'],
})
registerAdvancedCard({
  code: BLOOD,
  fightAction: true,
  noAttacksOfOpportunity: true,
  requiredInvestigatorTraits: ['Clairvoyant', 'Hunter', 'Sorcerer'],
  canPlay: (s, by) => targets(blood(0, 'combat'), s, by).length > 0,
  play: (s, by) => {
    const n = emptySlots(s, by, 'hand')
    return ask(
      by,
      targets(blood(n, 'combat'), s, by)
        .filter((e) => !attackBlocked(s, by, e, BLOOD))
        .flatMap((enemy) =>
          (['willpower', 'combat'] as const).map((skill): Choice => {
            const spec: BasicEvent = {
              ...blood(n, skill),
              fight: enemy.traits?.includes('Elite')
                ? {}
                : {
                    onDefeat: [
                      { type: 'EnemyToVictory', enemy: enemy.id, defeated: enemy },
                      { type: 'EventToVictory', investigator: by, code: BLOOD, points: 0 },
                    ],
                  },
            }
            return {
              label: `choice.fightUsing_${skill}`,
              params: { enemy: enemy.name },
              target: { type: 'enemy', id: enemy.id },
              then: [basicTest(spec, { state: s, investigator: by, code: BLOOD }, enemy)],
            }
          }),
        ),
    )
  },
})
