// RR: Attach To, As If, Activate, Costs, Slots, X, Evade, Move, Myriad, Limits.
import {
  assetSlots,
  canEnter,
  emptyArcaneSlots,
  engagedEnemies,
  getInvestigator,
  getLocation,
  immuneToPlayerCards,
  isMassive,
  moveBlocked,
  playerCardDef,
  type Asset,
  type Choice,
  type GameState,
  type InvestigatorId,
  type Message,
} from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  mayParticipate,
  registerAdvancedCard,
} from '../advanced-tests/common'
import { freeAbilities } from '../extra-actions/register'

const ECHO = '11075'
const WARD = '09087'
const DOUBLE = '11058'

const free = (s: GameState, code: string, location: string | null) =>
  location !== null &&
  !Object.values(s.locationAttachments ?? {}).some(
    (a) => a.location === location && cardName(a.code) === cardName(code),
  )
const here = (s: GameState, by: InvestigatorId) => getInvestigator(s, by).location
const attachHere =
  (code: string) =>
  (s: GameState, by: InvestigatorId): Message[] => {
    const location = here(s, by)
    return location === null
      ? []
      : [{ type: 'AttachEventToLocation', investigator: by, code, location, limitTitle: true }]
  }

/** The state seen by an ability performed as if its controller were at another location. */
function asIfAt(s: GameState, by: InvestigatorId, location: string): GameState {
  const mine = new Set(
    engagedEnemies(s, by)
      .filter((e) => !isMassive(s, e))
      .map((e) => e.id),
  )
  return {
    ...s,
    investigators: s.investigators.map((i) => (i.id === by ? { ...i, location } : i)),
    enemies: Object.fromEntries(
      Object.entries(s.enemies).map(([id, e]) => [id, mine.has(id) ? { ...e, location } : e]),
    ),
  }
}
type Use = Extract<Message, { type: 'UseAbility' }>
/** The activated ability again, whatever its target was; other costs still have to be paid. */
function repeats(
  s: GameState,
  by: InvestigatorId,
  used: { asset: string; key: string; actions: number },
  location: string,
): Choice[] {
  const kind = (key: string) => key.slice(used.asset.length + 1).split(':')[0]
  const all = freeAbilities(asIfAt(s, by, location), by, (a: Asset) => a.id === used.asset, true)
    .map((choice) => ({ choice, use: choice.then[0] as Use }))
    .filter(({ use }) => (use.printedActions ?? 0) > 0 === used.actions > 0)
  const same = all.filter(({ use }) => kind(use.key) === kind(used.key))
  return (same.length ? same : all).map(({ choice, use }) => ({
    ...choice,
    then: [
      {
        type: 'AsIfAt',
        investigator: by,
        location,
        then: [{ ...use, performed: true }, ...choice.then.slice(1)],
      },
    ],
  }))
}
registerAdvancedCard({
  code: ECHO,
  observesActivations: true,
  canPlay: (s, by) => free(s, ECHO, here(s, by)),
  play: attachHere(ECHO),
  locationAttachmentReactions: (s, t, self) => {
    if (t.type !== 'afterAssetAbility' || t.investigator !== self.owner) return []
    if (!mayParticipate(s, self.owner)) return []
    if (!playerCardDef(t.code)?.traits.some((x) => x === 'Spell' || x === 'Ritual')) return []
    const choices = repeats(s, self.owner, t, self.location)
    return choices.length
      ? [
          {
            key: self.id + ':echo',
            investigator: self.owner,
            label: 'ability.echo',
            params: {
              card: cardName(ECHO),
              asset: cardName(t.code),
              location: getLocation(s, self.location).name,
            },
            then: [
              ...ask(self.owner, choices),
              { type: 'ReturnLocationAttachment', attachment: self.id },
            ],
          },
        ]
      : []
  },
})

const inArcane = (s: GameState, by: InvestigatorId) =>
  Object.values(s.assets).filter(
    (a) =>
      a.owner === by &&
      !a.noSlot &&
      !playerCardDef(a.code)?.weakness &&
      assetSlots(a, s).includes('arcane'),
  )
const wardTargets = (s: GameState, by: InvestigatorId) =>
  engagedEnemies(s, by).filter((e) => !e.traits?.includes('Elite') && !immuneToPlayerCards(e))
/** Empty arcane slots, counting those of the cards that may still be discarded before playing. */
const potential = (s: GameState, by: InvestigatorId) =>
  emptyArcaneSlots(s, by) +
  inArcane(s, by).reduce((n, a) => n + assetSlots(a, s).filter((t) => t === 'arcane').length, 0)
registerAdvancedCard({
  code: WARD,
  costX: true,
  noAttacksOfOpportunity: true,
  xOptions: (s, by) => Array.from({ length: potential(s, by) }, (_, n) => n + 1),
  canPlay: (s, by) => wardTargets(s, by).length > 0 && potential(s, by) > 0,
  play: (_s, by, x = 0) => (x > 0 ? [continuation(WARD, by, 'clear', { x })] : []),
  effect: (s, by, step, d) => {
    const x = Number(d.x)
    if (step !== 'clear') return []
    const cards = inArcane(s, by)
    if (emptyArcaneSlots(s, by) < x && cards.length)
      return ask(
        by,
        cards.map((a) => ({
          label: 'choice.discardCard',
          params: { card: cardName(a.code) },
          target: { type: 'asset', id: a.id },
          then: [{ type: 'DiscardAsset', asset: a.id }, continuation(WARD, by, 'clear', { x })],
        })),
      )
    return ask(
      by,
      wardTargets(s, by).map((e) => ({
        label: 'choice.enemy',
        params: { enemy: e.name },
        target: { type: 'enemy', id: e.id },
        then: [
          {
            type: 'DamageEnemy',
            enemy: e.id,
            amount: Math.min(x, emptyArcaneSlots(s, by)),
            by,
            source: { code: WARD },
          },
        ],
      })),
    )
  },
})

registerAdvancedCard({
  code: DOUBLE,
  observesDepartures: true,
  canPlay: (s, by) => s.activeTurn === by && free(s, DOUBLE, here(s, by)),
  play: attachHere(DOUBLE),
  locationAttachmentReactions: (s, t, self) => {
    if (
      (t.type !== 'enemyEntersLocation' && t.type !== 'enemyLeavesLocation') ||
      t.location !== self.location ||
      !mayParticipate(s, self.owner)
    )
      return []
    const by = self.owner
    const enemy = s.enemies[t.enemy]
    const from = here(s, by)
    if (from === null) return []
    const choices: Choice[] = [
      ...(enemy &&
      !enemy.global &&
      !enemy.cannotBeEvaded &&
      !enemy.hasNoStats &&
      !immuneToPlayerCards(enemy)
        ? [
            {
              label: 'choice.doubleEvade',
              params: { enemy: enemy.name },
              target: { type: 'enemy' as const, id: enemy.id },
              then: [
                {
                  type: 'BeginSkillTest' as const,
                  investigator: by,
                  effectSource: DOUBLE,
                  skill: 'agility' as const,
                  difficulty: enemy.evade,
                  kind: { type: 'evade' as const, enemy: enemy.id },
                },
              ],
            },
          ]
        : []),
      ...(from !== self.location && !moveBlocked(s, by) && canEnter(s, by, self.location)
        ? [
            {
              label: 'choice.moveTo',
              params: { location: getLocation(s, self.location).name },
              target: { type: 'location' as const, id: self.location },
              then: [{ type: 'MoveTo' as const, investigator: by, location: self.location }],
            },
          ]
        : []),
    ]
    return choices.length
      ? [
          {
            key: self.id + ':double',
            investigator: by,
            label: 'ability.doppelganger',
            params: {
              card: cardName(DOUBLE),
              enemy: enemy?.name ?? (t.type === 'enemyLeavesLocation' ? t.name : ''),
            },
            then: [
              { type: 'ReturnLocationAttachment', attachment: self.id },
              ...ask(by, choices, true),
            ],
          },
        ]
      : []
  },
})
