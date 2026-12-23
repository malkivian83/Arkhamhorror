// RR: Blank, Elite, Fast, Evade, Attach To, Ready, Massive, Cannot, Limits, Exhaust, Additional
// Actions, Aloof, Parley, Mythos/Investigation/Enemy/Upkeep Phase.
import {
  engagedEnemies,
  enemiesAt,
  getInvestigator,
  immuneToPlayerCards,
  registerPlayerCard,
  registerTreachery,
  testEnemy,
  type Enemy,
  type GameState,
  type InvestigatorId,
  type Message,
  type SkillType,
  type Treachery,
} from '@lcg/engine'
import {
  ask,
  cardName,
  event,
  mayParticipate,
  option,
  registerAdvancedCard,
} from '../advanced-tests/common'
import { actionFlags, registerBasicEvent } from '../basic-events/register'
import { canGrant } from '../extra-actions/register'

const BIND = '02031'
const TRANSMOGRIFY = '10050'
const DIRTY_FIGHTING = '09073'
/** Each copy of Mind Wipe with the damage and horror it removes. */
const MIND_WIPE: Record<string, number> = { '01068': 0, '01568': 0, '50008': 1 }
const PHASE_BEGINS = [
  'mythosPhaseBegins',
  'investigationPhaseBegins',
  'enemyPhaseBegins',
  'upkeepPhaseBegins',
]

const elite = (e: Enemy) => (e.traits ?? []).includes('Elite')
const at = (s: GameState, by: InvestigatorId) => {
  const here = getInvestigator(s, by).location
  return here === null ? [] : enemiesAt(s, here)
}
const attach = (code: string, by: InvestigatorId, e: Enemy): Message[] =>
  elite(e) ? [] : [{ type: 'AttachPlayerCardToEnemy', investigator: by, code, enemy: e.id }]

for (const [code, reduction] of Object.entries(MIND_WIPE))
  registerAdvancedCard({
    code,
    observesUpkeepBegins: true,
    canPlay: () => false,
    handReactions: (s, t, by) => {
      const targets = at(s, by).filter((e) => !elite(e) && !immuneToPlayerCards(e))
      return PHASE_BEGINS.includes(t.type) && targets.length
        ? event(
            code,
            by,
            ask(
              by,
              targets.map((e) => ({
                label: 'choice.enemy',
                params: { enemy: e.name },
                target: { type: 'enemy', id: e.id },
                then: [
                  {
                    type: 'BlankEnemyText',
                    enemy: e.id,
                    effectSource: code,
                    ...(reduction ? { reduction } : {}),
                  },
                ],
              })),
            ),
          )
        : []
    },
  })

registerBasicEvent(BIND, {
  action: 'evade',
  skill: 'willpower',
  tags: ['spell'],
  onSuccess: ({ investigator }, enemy) => (enemy ? attach(BIND, investigator, enemy) : []),
})
registerTreachery({
  code: BIND,
  revelation: () => [],
  attachedWouldReady: (s: GameState, self: Treachery) => {
    const by = self.owner
    if (!by || self.placement.type !== 'enemy' || getInvestigator(s, by).eliminated) return []
    if (!mayParticipate(s, by)) return []
    const enemy = s.enemies[self.placement.enemy]
    return enemy
      ? ask(
          by,
          [
            {
              label: 'ability.keepBound',
              params: { card: cardName(BIND), enemy: enemy.name },
              then: [
                {
                  type: 'BeginSkillTest',
                  investigator: by,
                  source: self.id,
                  effectSource: BIND,
                  skill: 'willpower',
                  difficulty: 3,
                  kind: {
                    type: 'effect',
                    source: cardName(BIND),
                    onSuccess: [{ type: 'KeepEnemyBound', enemy: enemy.id }],
                    onFail: [{ type: 'DiscardTreachery', treachery: self.id }],
                    onFailEach: [],
                  },
                },
              ],
            },
            { label: 'choice.skip', then: [] },
          ],
          true,
        )
      : []
  },
})

registerPlayerCard({
  code: TRANSMOGRIFY,
  ...actionFlags({ action: 'evade' }),
  canPlay: (s, by) => engagedEnemies(s, by).length > 0,
  play: (s, by) =>
    ask(
      by,
      engagedEnemies(s, by).flatMap((e) =>
        (['intellect', 'agility'] as SkillType[]).map((skill) => ({
          label: 'choice.evadeWith_' + skill,
          params: { enemy: e.name },
          target: { type: 'enemy' as const, id: e.id },
          then: [
            {
              type: 'BeginSkillTest' as const,
              investigator: by,
              effectSource: TRANSMOGRIFY,
              skill,
              difficulty: e.evade,
              tags: ['gambit', 'science'],
              // Attached with the evasion itself, so this evasion already meets its reaction.
              kind: {
                type: 'evade' as const,
                enemy: e.id,
                onEvaded: attach(TRANSMOGRIFY, by, e),
              },
            },
          ],
        })),
      ),
    ),
})
registerTreachery({
  code: TRANSMOGRIFY,
  revelation: () => [],
  attachedEnemy: { gains: ['massive'] },
  attachedEnemyCannotMove: true,
  reactions: (s, t, self) => {
    if (t.type !== 'afterEvade' || self.placement.type !== 'enemy') return []
    const enemy = s.enemies[t.enemy]
    if (!enemy || self.placement.enemy !== enemy.id || !mayParticipate(s, t.investigator)) return []
    return (s.locations[enemy.location]?.clues ?? 0) > 0
      ? [
          {
            key: self.id + ':clue',
            investigator: t.investigator,
            label: 'ability.transmogrifiedClue',
            params: { card: cardName(TRANSMOGRIFY) },
            limit: { per: 'round' },
            then: [
              {
                type: 'DiscoverClues',
                investigator: t.investigator,
                amount: 1,
                location: enemy.location,
              },
            ],
          },
        ]
      : []
  },
})

registerAdvancedCard({
  code: DIRTY_FIGHTING,
  canPlay: (s, by) =>
    !Object.values(s.assets).some((a) => a.owner === by && a.code === DIRTY_FIGHTING),
  skillModifier: (s, a, t) =>
    t.investigator === a.owner &&
    (t.kind.type === 'fight' || t.kind.type === 'evade' || t.tags?.includes('parley')) &&
    testEnemy(s, t)?.exhausted
      ? 2
      : 0,
  reactions: (s, t, a) => {
    if (t.type !== 'afterEvade' || t.investigator !== a.owner || a.exhausted) return []
    const rule = { types: ['fight'], enemy: t.enemy, ignoreAloof: true }
    return s.enemies[t.enemy] && canGrant(s, a.owner, rule)
      ? [
          {
            ...option(a, [
              { type: 'ExhaustAsset', asset: a.id },
              { type: 'TakeImmediateAction', investigator: a.owner, rule },
            ]),
            label: 'ability.dirtyFight',
            params: { card: cardName(a.code), enemy: s.enemies[t.enemy]!.name },
          },
        ]
      : []
  },
})
