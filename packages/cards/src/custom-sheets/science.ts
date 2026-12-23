// RR: Customizable, Uses, Forced, Fast, Skill Test. Alchemical Distillation, Empirical Hypothesis.
import {
  fastAbilitiesBlocked,
  getInvestigator,
  shroudOf,
  testMargin,
  type Asset,
  type Choice,
  type GameState,
  type InvestigatorId,
  type Message,
  type ReactionOption,
  type Trigger,
} from '@lcg/engine'
import { exhaust, option, registerAdvancedCard, spend } from '../advanced-tests/common'
import { together } from '../borrowed-plays/common'
import { ask, cardName, continuation, moveChoices } from '../dunwich-pilot/effects'
import { arcaneUses, has, hereOf, list, skip, type Data } from './common'

const FLASK = '09040'
const flask = (by: InvestigatorId, step: string, d: Data) => continuation(FLASK, by, step, d)
registerAdvancedCard({
  code: FLASK,
  abilities: (s, self, by) =>
    self.owner !== by || self.uses < 1
      ? []
      : together(s, by).map((i) => ({
          key: self.id + ':distill:' + i.id,
          label: 'ability.distill',
          params: { card: cardName(FLASK), name: i.name },
          target: { type: 'investigator', id: i.id },
          actions: 1,
          provokes: true,
          costs: [spend(self)],
          then: [flask(by, 'test', { asset: self.id, who: i.id })],
        })),
  effect: (s, by, step, d) => {
    const self = s.assets[String(d.asset)]
    if (step === 'test') {
      const test = (bonus: number): Message => ({
        type: 'BeginSkillTest',
        investigator: by,
        ...(self ? { source: self.id } : {}),
        effectSource: FLASK,
        skill: 'intellect',
        difficulty: 1 + 2 * bonus,
        kind: {
          type: 'effect',
          source: cardName(FLASK),
          onSuccess: [
            flask(by, 'success', {
              who: d.who ?? by,
              bonus,
              twice: !!self && has(self, 'perfected'),
              options: JSON.stringify(
                self
                  ? [
                      'mendingDistillate',
                      'calmingDistillate',
                      'enlighteningDistillate',
                      'quickeningDistillate',
                    ].filter((o) => has(self, o))
                  : [],
              ),
            }),
          ],
          onFail: [],
          onFailEach: [],
        },
      })
      return self && has(self, 'empowered')
        ? ask(
            by,
            [0, 1].map((bonus) => ({
              label: bonus ? 'choice.distillEmpowered' : 'choice.distillPlain',
              then: [test(bonus)],
            })),
            true,
          )
        : [test(0)]
    }
    if (step === 'success') {
      const twice = !!d.twice && !!s.skillTest && testMargin(s.skillTest) >= 2
      return [flask(String(d.who), 'drink', { ...d, left: twice ? 2 : 1 })]
    }
    if (step === 'move') {
      const moves = moveChoices(s, by)
      return moves.length && Number(d.left) > 0
        ? ask(
            by,
            [
              skip,
              ...moves.map((m) => ({
                ...m,
                then: [...m.then, flask(by, 'move', { left: Number(d.left) - 1 })],
              })),
            ],
            true,
          )
        : []
    }
    if (step !== 'drink') return []
    const i = getInvestigator(s, by)
    if (i.eliminated) return []
    const n = 2 + Number(d.bonus)
    const known = list(d.options),
      done = list(d.done)
    const effects: Record<string, Choice | false> = {
      draw: {
        label: 'choice.distillDraw',
        params: { n },
        then: [{ type: 'DrawCards', investigator: by, amount: n }],
      },
      resources: {
        label: 'choice.distillResources',
        params: { n },
        then: [{ type: 'GainResources', investigator: by, amount: n }],
      },
      mendingDistillate: i.damage > 0 && {
        label: 'choice.distillDamage',
        params: { n },
        then: [{ type: 'Heal', investigator: by, damage: n, horror: 0 }],
      },
      calmingDistillate: i.horror > 0 && {
        label: 'choice.distillHorror',
        params: { n },
        then: [{ type: 'Heal', investigator: by, damage: 0, horror: n }],
      },
      enlighteningDistillate: {
        label: 'choice.distillCharge',
        params: { n: n - 1 },
        then: ask(
          by,
          Object.values(s.assets)
            .filter((a) => a.owner === by && arcaneUses(a.code))
            .map((a) => ({
              label: 'choice.card',
              params: { card: cardName(a.code) },
              target: { type: 'asset', id: a.id },
              then: [{ type: 'AddUses', asset: a.id, amount: n - 1 }],
            })),
          true,
        ),
      },
      quickeningDistillate: moveChoices(s, by).length > 0 && {
        label: 'choice.distillMove',
        params: { n },
        then: [flask(by, 'move', { left: n })],
      },
    }
    const choices = Object.entries(effects).flatMap(([key, choice]) =>
      choice &&
      choice.then.length &&
      !done.includes(key) &&
      (['draw', 'resources'].includes(key) || known.includes(key))
        ? [
            {
              ...choice,
              then: [
                ...choice.then,
                ...(Number(d.left) > 1
                  ? [flask(by, 'drink', { ...d, left: 1, done: JSON.stringify([...done, key]) })]
                  : []),
              ],
            },
          ]
        : [],
    )
    return ask(by, [...choices, ...(done.length ? [skip] : [])], true)
  },
})

const THEORY = '09041'
/** Criterion → option that adds it and whether this event meets it for that investigator. */
const CRITERIA: Record<
  string,
  { needs?: string; met: (s: GameState, t: Trigger) => InvestigatorId | undefined }
> = {
  fail: {
    met: (_s, t) =>
      t.type === 'afterSkillTest' && !t.succeeded && t.margin <= -2 ? t.investigator : undefined,
  },
  succeed: {
    met: (_s, t) =>
      t.type === 'afterSkillTest' && t.succeeded && t.margin >= 3 ? t.investigator : undefined,
  },
  hand: {
    needs: 'pessimisticOutlook',
    met: (_s, t) => (t.type === 'handEmptied' ? t.investigator : undefined),
  },
  dealt: {
    needs: 'trialAndError',
    met: (_s, t) =>
      t.type === 'afterDamageAssigned' && t.dealt.some((x) => x.damage + x.horror > 0)
        ? t.investigator
        : undefined,
  },
  discard: {
    needs: 'independentVariable',
    met: (_s, t) => (t.type === 'discardedFromPlay' ? t.investigator : undefined),
  },
  location: {
    needs: 'fieldResearch',
    met: (s, t) => {
      if (t.type !== 'afterMove') return undefined
      const here = hereOf(s, t.investigator)
      return here !== null && shroudOf(s, here) >= 3 ? t.investigator : undefined
    },
  },
}
const theory = (by: InvestigatorId, step: string, d: Data) => continuation(THEORY, by, step, d)
const chosenThisRound = (s: GameState, self: Asset) =>
  self.abilityState?.round === s.round ? list(self.abilityState.chosen) : []
const criteria = (s: GameState, self: Asset, fresh: boolean): Choice[] =>
  Object.entries(CRITERIA)
    .filter(
      ([key, c]) =>
        (!c.needs || has(self, c.needs)) && !(fresh && chosenThisRound(s, self).includes(key)),
    )
    .map(([key]) => ({
      label: 'choice.criterion_' + key,
      then: [
        {
          type: 'SetAssetAbilityState',
          asset: self.id,
          values: {
            round: s.round,
            criterion: key,
            chosen: JSON.stringify([...chosenThisRound(s, self), key]),
          },
        },
        ...(fresh ? [{ type: 'ReadyAsset' as const, asset: self.id }] : []),
      ],
    }))
registerAdvancedCard({
  code: THEORY,
  limitTitle: true,
  observesHandAndDiscards: true,
  forced: (s, t, self) =>
    t.type === 'roundBegins' && !getInvestigator(s, self.owner).eliminated
      ? ask(self.owner, criteria(s, self, false), true)
      : [],
  reactions: (s, t, self) => {
    if (self.exhausted || self.abilityState?.round !== s.round) return []
    const who = CRITERIA[String(self.abilityState.criterion)]?.met(s, t)
    const here = hereOf(s, self.owner)
    if (
      who === undefined ||
      (who !== self.owner && !(has(self, 'peerReview') && here !== null && hereOf(s, who) === here))
    )
      return []
    return [
      option(self, [
        exhaust(self),
        { type: 'AddUses', asset: self.id, amount: 1 },
        ...(has(self, 'alternativeHypothesis')
          ? [theory(self.owner, 'alternative', { asset: self.id })]
          : []),
      ]),
    ]
  },
  fastOptions: (s, self) => {
    const users = has(self, 'peerReview') ? together(s, self.owner).map((i) => i.id) : [self.owner]
    return users
      .filter((by) => !fastAbilitiesBlocked(s, by))
      .flatMap((by): ReactionOption[] => {
        const here = hereOf(s, by)
        const fast = (key: string, cost: number, then: Message[]): ReactionOption[] =>
          self.uses >= cost
            ? [
                {
                  key: `${self.id}:${key}:${by}`,
                  investigator: by,
                  label: 'ability.hypothesis_' + key,
                  params: { card: cardName(THEORY), n: cost },
                  target: { type: 'asset', id: self.id },
                  then: [{ type: 'SpendUses', asset: self.id, amount: cost }, ...then],
                },
              ]
            : []
        return [
          ...fast('draw', 1, [{ type: 'DrawCards', investigator: by, amount: 1 }]),
          ...(has(self, 'researchGrant')
            ? fast('grant', 2, [{ type: 'DiscountNextCard', investigator: by, amount: 3 }])
            : []),
          ...(has(self, 'irrefutableProof') && here !== null && (s.locations[here]?.clues ?? 0) > 0
            ? fast('proof', 3, [
                { type: 'DiscoverClues', investigator: by, amount: 1, location: here },
              ])
            : []),
        ]
      })
  },
  effect: (s, by, step, d) => {
    const self = s.assets[String(d.asset)]
    if (step !== 'alternative' || !self) return []
    const choices = criteria(s, self, true)
    return choices.length ? ask(by, [...choices, skip], true) : []
  },
})
