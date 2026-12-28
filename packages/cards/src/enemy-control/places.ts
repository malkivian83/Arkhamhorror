// RR: Attach To, Shroud, Modifiers, Ownership and Control, Unique, Slots, Defeat, Cancel, In Play
// and Out of Play, Set Aside, Immune, Max X per game, Costs, Fast, Card Level.
import {
  getInvestigator,
  getLocation,
  playerCardDef,
  type AbilityOption,
  type Choice,
  type Enemy,
  type EnemyCard,
  type GameState,
  type InvestigatorId,
  type LocationAttachment,
} from '@lcg/engine'
import { findEnemy, enemyBehavior, immuneToPlayerCards } from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  event,
  mayParticipate,
  option,
  registerAdvancedCard,
} from '../advanced-tests/common'

const KEY = '04270'
const JAR = '09089'
const VORTEX = '11124'
const SHRINE = '07310'
const elite = (e: { traits?: string[] }) => (e.traits ?? []).includes('Elite')

registerAdvancedCard({
  code: KEY,
  setsShroud: 1,
  abilities: (s, a) => {
    const here = getInvestigator(s, a.owner).location
    const target = a.atLocation ?? here
    // Se une a tu Lugar o se retira de tu Lugar: unida a otro, no se puede tocar.
    return target === null || target !== here || !s.locations[target]
      ? []
      : [
          {
            key: a.id + ':key',
            label: a.atLocation ? 'ability.detachKey' : 'ability.attachKey',
            params: { card: cardName(KEY), location: getLocation(s, target).name },
            actions: 1,
            provokes: true,
            then: [
              {
                type: 'AttachAssetToLocation',
                asset: a.id,
                location: a.atLocation ? null : target,
              },
            ],
          },
        ]
  },
})

const shares = (a: EnemyCard, b: Enemy) => (a.traits ?? []).some((t) => b.traits?.includes(t))
registerAdvancedCard({
  code: JAR,
  currentExtraSlots: (_s, a) => ({ arcane: a.enemiesBeneath?.length ?? 0 }),
  reactions: (s, t, a) => {
    const beneath = a.enemiesBeneath ?? []
    if (t.type === 'enemyDefeated')
      return beneath.length < 2 &&
        !elite(t.enemy) &&
        !s.enemies[t.enemy.id] &&
        t.enemy.location === getInvestigator(s, a.owner).location
        ? [
            {
              ...option(a, [{ type: 'PlaceEnemyBeneath', asset: a.id, enemy: t.enemy }]),
              label: 'ability.jarEnemy',
              params: { card: cardName(JAR), enemy: t.enemy.name },
            },
          ]
        : []
    if (t.type !== 'whenEnemyAttacks' || t.investigator !== a.owner) return []
    const attacker = findEnemy(s, t.enemy)
    if (
      !attacker ||
      s.canceledAttack === t.enemy ||
      enemyBehavior(attacker.code)?.attacksCannotBeCanceled
    )
      return []
    return beneath.flatMap((e, index) =>
      shares(e, attacker)
        ? [
            {
              ...option(
                a,
                [
                  { type: 'DiscardEnemyBeneath', asset: a.id, index },
                  { type: 'CancelEnemyAttack', enemy: attacker.id },
                ],
                ':release' + index,
              ),
              label: 'ability.jarCancel',
              params: { card: cardName(JAR), enemy: e.name, attacker: attacker.name },
            },
          ]
        : [],
    )
  },
})

const vortexTargets = (s: GameState) =>
  Object.values(s.locations).filter((l) =>
    Object.values(s.enemies).some(
      (e) => !e.global && e.location === l.id && !elite(e) && !immuneToPlayerCards(e),
    ),
  )
registerAdvancedCard({
  code: VORTEX,
  requiredInvestigatorTraits: ['Performer', 'Sorcerer'],
  canPlay: () => false,
  handReactions: (s, t, by) =>
    t.type === 'investigationPhaseBegins' && vortexTargets(s).length
      ? event(
          VORTEX,
          by,
          ask(
            by,
            vortexTargets(s).map((l) => ({
              label: 'choice.vortex',
              params: { location: l.name },
              target: { type: 'location', id: l.id },
              then: [{ type: 'SetAsideEnemies', location: l.id }],
            })),
          ),
        ).map((o) => ({ ...o, limit: { per: 'game' as const, group: true } }))
      : [],
})

/** Combined level 5 or less; weaknesses have no level and do not qualify. */
const level = (code: string) => {
  const def = playerCardDef(code)
  return !def || def.weakness ? undefined : def.xp
}
const returnable = (s: GameState, by: InvestigatorId, left: number) =>
  [...new Set(getInvestigator(s, by).discard)].filter((c) => (level(c) ?? Infinity) <= left)
const shrineInPlay = (s: GameState) =>
  Object.values(s.locationAttachments ?? {}).some((a) => a.code === SHRINE)
registerAdvancedCard({
  code: SHRINE,
  canPlay: (s, by) => getInvestigator(s, by).location !== null && !shrineInPlay(s),
  play: (s, by) => {
    const location = getInvestigator(s, by).location
    return location === null || shrineInPlay(s)
      ? []
      : [
          {
            type: 'AttachEventToLocation',
            investigator: by,
            code: SHRINE,
            location,
            resources: 3,
          },
        ]
  },
  locationAttachmentAbilities: (s, a: LocationAttachment, by): AbilityOption[] =>
    a.exhausted ||
    (a.resources ?? 0) < 1 ||
    getInvestigator(s, by).location !== a.location ||
    !mayParticipate(s, by) ||
    s.encounterDeck.length + s.encounterDiscard.length === 0 ||
    !returnable(s, by, 5).length
      ? []
      : [
          {
            key: a.id + ':shrine:' + by,
            label: 'ability.shrine',
            params: { card: cardName(SHRINE), n: String(a.resources) },
            actions: 0,
            provokes: false,
            then: [
              { type: 'ExhaustLocationAttachment', attachment: a.id },
              { type: 'SpendLocationAttachment', attachment: a.id, amount: 1 },
              { type: 'DrawEncounterCard', investigator: by },
              continuation(SHRINE, by, 'return', { cards: 2, left: 5 }),
            ],
          },
        ],
  effect: (s, by, step, d) => {
    if (step !== 'return' || getInvestigator(s, by).eliminated) return []
    const left = Number(d.left)
    const cards = Number(d.cards)
    const choices = returnable(s, by, left).map((code): Choice => ({
      label: 'choice.returnLevel',
      params: { card: cardName(code), level: String(level(code)) },
      then: [
        { type: 'DiscardToHand', investigator: by, code },
        ...(cards > 1
          ? [
              continuation(SHRINE, by, 'return', {
                cards: cards - 1,
                left: left - (level(code) ?? 0),
              }),
            ]
          : []),
      ],
    }))
    return choices.length ? ask(by, [...choices, { label: 'choice.skip', then: [] }], true) : []
  },
})
