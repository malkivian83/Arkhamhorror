// RR: Customizable, Slots, Costs, As If, Parley, Attach To. Living Ink, Summoned Servitor, Power Word.
import {
  attachedStat,
  attackBlocked,
  enemiesAt,
  enemyMaxHealth,
  enemyNeighbours,
  getInvestigator,
  getLocation,
  immuneToPlayerCards,
  investigationBlocked,
  investigatorsAt,
  playerCardBehavior,
  recordedChoices,
  registerTreachery,
  shroudOf,
  turnStartedAt,
  type AbilityOption,
  type Asset,
  type Choice,
  type Enemy,
  type GameState,
  type InvestigatorId,
  type Message,
  type Treachery,
} from '@lcg/engine'
import { exhaust, option, registerAdvancedCard } from '../advanced-tests/common'
import { together } from '../borrowed-plays/common'
import { ask, cardName, continuation, moveChoices } from '../dunwich-pilot/effects'
import { elite, has, hereOf, list, owns, skip, type Data } from './common'

const INK = '09079'
registerAdvancedCard({
  code: INK,
  discardWhenEmpty: true,
  playAsset: (s, by, entry) => {
    const others = together(s, by).filter((i) => i.id !== by)
    return owns(s, by, INK, 'shiftingInk') && others.length
      ? ask(
          by,
          [getInvestigator(s, by), ...others].map((i) => ({
            label: 'choice.controller',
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
          true,
        )
      : [entry]
  },
  forced: (s, t, self): Message[] => {
    if (t.type !== 'turnBegins' || t.investigator !== self.owner) return []
    const remove: Message = { type: 'RemoveUses', asset: self.id, amount: 1 }
    return has(self, 'subtleDepiction')
      ? ask(
          self.owner,
          [
            { label: 'choice.inkFade', then: [remove] },
            {
              label: 'choice.inkIgnore',
              then: [
                {
                  type: 'SetAssetAbilityState',
                  asset: self.id,
                  values: { ignoredRound: s.round },
                },
              ],
            },
          ],
          true,
        )
      : [remove]
  },
  skillModifier: (s, self, test) => {
    if (self.abilityState?.ignoredRound === s.round || test.skill === 'resource') return 0
    const vibrant = has(self, 'vibrancy')
    return recordedChoices(INK, self.customization).includes(test.skill)
      ? 1 + Number(vibrant)
      : 0 - Number(vibrant)
  },
  reactions: (_s, t, self) =>
    t.type === 'afterRevealChaosToken' &&
    t.investigator === self.owner &&
    typeof t.token !== 'number' &&
    !self.exhausted &&
    has(self, 'macabreDepiction')
      ? [option(self, [exhaust(self), { type: 'AddUses', asset: self.id, amount: 1 }])]
      : [],
})

const SERVITOR = '09080'
const servitor = (by: InvestigatorId, step: string, d: Data) => continuation(SERVITOR, by, step, d)
const sacrifices = (s: GameState, by: InvestigatorId) =>
  Object.values(s.assets).filter(
    (a) => a.owner === by && !playerCardBehavior(a.code)?.permanent && !a.expeditionPartner,
  )
/** Different actions it has taken this turn. */
const taken = (s: GameState, self: Asset) => {
  const prefix = self.id + ':servitor:'
  return new Set(
    s.abilityUses
      .filter((u) => u.key.startsWith(prefix) && u.turn === turnStartedAt(s))
      .map((u) => u.key.slice(prefix.length)),
  )
}
registerAdvancedCard({
  code: SERVITOR,
  canPlay: (s, by) => sacrifices(s, by).length > 0,
  additionalPlayCosts: (s, by) =>
    ask(
      by,
      sacrifices(s, by).flatMap((a): Choice[] => {
        const shared = {
          params: { card: cardName(a.code) },
          target: { type: 'asset' as const, id: a.id },
        }
        return [
          {
            ...shared,
            label: 'choice.discard',
            then: [{ type: 'DiscardAsset', asset: a.id, asCost: true }],
          },
          ...(owns(s, by, SERVITOR, 'dreamingCall')
            ? [
                {
                  ...shared,
                  label: 'choice.returnToHand',
                  then: [{ type: 'ReturnAssetToHand' as const, asset: a.id }],
                },
              ]
            : []),
        ]
      }),
      true,
    ),
  forced: (s, t, self): Message[] => {
    const here = hereOf(s, self.owner)
    return t.type === 'afterAssetEntersPlay' && t.asset === self.id && here !== null
      ? [{ type: 'AttachAssetToLocation', asset: self.id, location: here }]
      : []
  },
  soaksFor: (s, self, who) => !!self.atLocation && hereOf(s, who) === self.atLocation,
  abilities: (s, self, by) => {
    const at = self.atLocation
    if (self.owner !== by || s.activeTurn !== by || !at || !s.locations[at] || s.skillTest)
      return []
    const done = taken(s, self)
    if (done.size >= (has(self, 'daemonicInfluence') ? 2 : 1)) return []
    const act = (
      key: string,
      label: string,
      then: Message[],
      extra: Partial<AbilityOption>,
    ): AbilityOption[] =>
      done.has(key)
        ? []
        : [
            {
              key: `${self.id}:servitor:${key}`,
              label,
              actions: 0,
              provokes: false,
              limit: { per: 'turn' },
              then,
              ...extra,
            },
          ]
    const card = cardName(SERVITOR)
    const test = {
      type: 'BeginSkillTest' as const,
      investigator: by,
      source: self.id,
      effectSource: SERVITOR,
      baseSkill: 4,
    }
    const enemies = enemiesAt(s, at)
    return [
      ...getLocation(s, at)
        .connections.filter((to) => s.locations[to]?.revealed)
        .flatMap((to) =>
          act('move', 'ability.servitorMove', [servitor(by, 'move', { asset: self.id, to })], {
            params: { card, location: getLocation(s, to).name },
            target: { type: 'location', id: to },
          }),
        ),
      ...(has(self, 'claws')
        ? enemies
            .filter((e) => !e.hasNoStats && !attackBlocked(s, by, e, SERVITOR))
            .flatMap((e) =>
              act(
                'fight',
                'ability.fightWith',
                [
                  {
                    ...test,
                    skill: 'combat',
                    difficulty: e.fight,
                    ignoredEnemyKeywords: ['aloof', 'retaliate'],
                    kind: { type: 'fight', enemy: e.id },
                  },
                ],
                { params: { card, enemy: e.name }, target: { type: 'enemy', id: e.id } },
              ),
            )
        : []),
      ...(has(self, 'jaws')
        ? enemies
            .filter((e) => !e.hasNoStats && !e.cannotBeEvaded && !immuneToPlayerCards(e))
            .flatMap((e) =>
              act(
                'evade',
                'ability.servitorEvade',
                [
                  {
                    ...test,
                    skill: 'agility',
                    difficulty: e.evade,
                    ignoredEnemyKeywords: ['alert'],
                    kind: { type: 'evade', enemy: e.id },
                  },
                ],
                { params: { card, enemy: e.name }, target: { type: 'enemy', id: e.id } },
              ),
            )
        : []),
      ...(has(self, 'eyes') && s.locations[at].revealed && !investigationBlocked(s, at)
        ? act(
            'investigate',
            'ability.servitorInvestigate',
            [
              {
                ...test,
                skill: 'intellect',
                difficulty: shroudOf(s, at),
                kind: { type: 'investigate', location: at },
              },
            ],
            {
              params: { card, location: getLocation(s, at).name },
              target: { type: 'location', id: at },
            },
          )
        : []),
    ]
  },
  effect: (s, by, step, d) => {
    const self = s.assets[String(d.asset)],
      to = String(d.to)
    if (step === 'follow') {
      const move = moveChoices(s, by).filter(
        (c) => c.target?.type === 'location' && c.target.id === to,
      )
      return move.length ? ask(by, [...move, skip], true) : []
    }
    if (step !== 'move' || !self || !s.locations[to]) return []
    return [
      { type: 'AttachAssetToLocation', asset: self.id, location: to },
      ...(has(self, 'wings') && self.atLocation === hereOf(s, by)
        ? [servitor(by, 'follow', { to })]
        : []),
    ]
  },
})

const WORD = '09081'
const word = (by: InvestigatorId, step: string, d: Data) => continuation(WORD, by, step, d)
const stat = (s: GameState, e: Enemy, key: 'fight' | 'evade') =>
  Math.max(0, e[key] + attachedStat(s, e.id, key))
const bound = (s: GameState, t: Treachery): Enemy | undefined =>
  t.placement.type === 'enemy' ? s.enemies[t.placement.enemy] : undefined
/** What each command would do now to that enemy, as choices of who gives it. */
const COMMANDS: Record<
  string,
  { needs?: string; choices: (s: GameState, by: InvestigatorId, e: Enemy) => Choice[] }
> = {
  go: {
    choices: (s, _by, e) =>
      enemyNeighbours(s, e.location, e)
        .filter((to) => s.locations[to])
        .map((to) => ({
          label: 'choice.moveEnemyTo',
          params: { enemy: e.name, location: getLocation(s, to).name },
          target: { type: 'location', id: to },
          then: [{ type: 'MoveEnemy', enemy: e.id, location: to }],
        })),
  },
  cower: {
    choices: (_s, _by, e) =>
      e.exhausted
        ? []
        : [
            {
              label: 'choice.enemy',
              params: { enemy: e.name },
              then: [{ type: 'ExhaustEnemy', enemy: e.id }],
            },
          ],
  },
  betray: {
    needs: 'betray',
    choices: (s, by, e) =>
      enemiesAt(s, e.location)
        .filter((x) => !immuneToPlayerCards(x) && stat(s, x, 'fight') <= stat(s, e, 'fight'))
        .map((x) => ({
          label: 'choice.enemy',
          params: { enemy: x.name },
          target: { type: 'enemy', id: x.id },
          then: [{ type: 'DamageEnemy', enemy: x.id, amount: 1, by, source: { code: WORD } }],
        })),
  },
  mercy: {
    needs: 'mercy',
    choices: (s, by, e) =>
      investigatorsAt(s, e.location)
        .filter((i) => !i.eliminated)
        .flatMap((i) =>
          (['damage', 'horror'] as const)
            .filter((kind) => i[kind] > 0 && e[kind] > 0)
            .map((kind) => ({
              label: 'choice.mercy_' + kind,
              params: { name: i.name, n: e[kind] },
              then: [
                {
                  type: 'Heal' as const,
                  investigator: i.id,
                  damage: 0,
                  horror: 0,
                  [kind]: e[kind],
                  healer: by,
                },
              ],
            })),
        ),
  },
  confess: {
    needs: 'confess',
    choices: (s, by, e) =>
      (s.locations[e.location]?.clues ?? 0) > 0 && enemyMaxHealth(s, e) >= shroudOf(s, e.location)
        ? [
            {
              label: 'choice.enemy',
              params: { enemy: e.name },
              then: [{ type: 'DiscoverClues', investigator: by, amount: 1, location: e.location }],
            },
          ]
        : [],
  },
  distract: {
    needs: 'distract',
    choices: (s, by, e) =>
      enemiesAt(s, e.location)
        .filter(
          (x) =>
            !x.cannotBeEvaded &&
            !immuneToPlayerCards(x) &&
            (!x.exhausted || x.engagedWith !== null) &&
            stat(s, x, 'evade') <= stat(s, e, 'evade'),
        )
        .map((x) => ({
          label: 'choice.enemy',
          params: { enemy: x.name },
          target: { type: 'enemy', id: x.id },
          then: [{ type: 'EvadeEnemy', enemy: x.id, by }],
        })),
  },
}
const near = (s: GameState, by: InvestigatorId, self: Treachery) => {
  const here = hereOf(s, by),
    at = bound(s, self)?.location
  return (
    here !== null &&
    at !== undefined &&
    (at === here || (owns(s, by, WORD, 'bonded') && !!s.locations[here]?.connections.includes(at)))
  )
}
/** The enemies that hear a command: the attached one and, once thrice spoken, the others. */
const listeners = (s: GameState, by: InvestigatorId, self: Treachery): Enemy[] => {
  const first = bound(s, self)
  const others = owns(s, by, WORD, 'thriceSpoken')
    ? Object.values(s.treacheries).flatMap((t) =>
        t.code === WORD && t.owner === by && t.id !== self.id ? (bound(s, t) ?? []) : [],
      )
    : []
  return [...new Map([...(first ? [first] : []), ...others].map((e) => [e.id, e])).values()]
}
const given = (s: GameState, self: Treachery) =>
  self.abilityState?.round === s.round ? list(self.abilityState.given) : []
const orders = (s: GameState, by: InvestigatorId, self: Treachery) =>
  Object.entries(COMMANDS)
    .filter(
      ([key, c]) =>
        (!c.needs || owns(s, by, WORD, c.needs)) &&
        !given(s, self).includes(key) &&
        listeners(s, by, self).some((e) => c.choices(s, by, e).length > 0),
    )
    .map(([key]) => key)
registerAdvancedCard({
  code: WORD,
  canPlay: (s, by) =>
    s.activeTurn === by &&
    enemiesAt(s, hereOf(s, by)!).some((e) => !elite(e) && !immuneToPlayerCards(e)),
  play: (s, by) =>
    ask(
      by,
      enemiesAt(s, hereOf(s, by)!)
        .filter((e) => !elite(e) && !immuneToPlayerCards(e))
        .map((e) => ({
          label: 'choice.enemy',
          params: { enemy: e.name },
          target: { type: 'enemy', id: e.id },
          then: [{ type: 'AttachPlayerCardToEnemy', investigator: by, code: WORD, enemy: e.id }],
        })),
    ),
  effect: (s, by, step, d) => {
    if (step === 'give') {
      const e = s.enemies[String(d.enemy)]
      return e ? ask(by, COMMANDS[String(d.command)]?.choices(s, by, e) ?? []) : []
    }
    const self = s.treacheries[String(d.word)]
    if (step !== 'command' || !self) return []
    const left = Number(d.left)
    return ask(
      by,
      [
        ...orders(s, by, self).map((key): Choice => ({
          label: 'choice.word_' + key,
          then: [
            {
              type: 'SetTreacheryAbilityState',
              treachery: self.id,
              values: { round: s.round, given: JSON.stringify([...given(s, self), key]) },
            },
            ...listeners(s, by, self).map((e) => word(by, 'give', { command: key, enemy: e.id })),
            ...(left > 1
              ? [word(by, 'command', { word: self.id, left: left - 1, more: true })]
              : []),
          ],
        })),
        ...(d.more ? [skip] : []),
      ],
      true,
    )
  },
})
registerTreachery({
  code: WORD,
  revelation: () => [],
  abilitiesFrom: (s, self, location) =>
    !!self.owner && hereOf(s, self.owner) === location && near(s, self.owner, self),
  abilities: (s, self, by) =>
    self.owner === by && near(s, by, self) && orders(s, by, self).length
      ? [
          {
            key: self.id + ':parley',
            label: 'ability.powerWord',
            params: { card: cardName(WORD), enemy: bound(s, self)!.name },
            target: { type: 'enemy', id: bound(s, self)!.id },
            actions: 1,
            provokes: false,
            parley: true,
            then: [
              word(by, 'command', {
                word: self.id,
                left: owns(s, by, WORD, 'tonguetwister') ? 2 : 1,
              }),
            ],
          },
        ]
      : [],
  fastOptions: (s, self) =>
    self.owner &&
    !getInvestigator(s, self.owner).eliminated &&
    bound(s, self) &&
    owns(s, self.owner, WORD, 'greaterControl')
      ? [
          {
            key: self.id + ':return',
            investigator: self.owner,
            label: 'ability.powerWordReturn',
            params: { card: cardName(WORD), enemy: bound(s, self)!.name },
            then: [{ type: 'ReturnLocationAttachment', attachment: self.id }],
          },
        ]
      : [],
})
