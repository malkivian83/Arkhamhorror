// RR: Parley, Fight, Take an Action, Evade, Skill Tests, Costs, Instead.
import {
  enemiesAt,
  getInvestigator,
  playerCardDef,
  testMargin,
  type Choice,
  type GameState,
  type ImmediateActionRule,
  type Message,
} from '@lcg/engine'
import { ask, cardName, continuation, registerAdvancedCard } from '../advanced-tests/common'
import { basicTest, targets, type BasicEvent } from '../basic-events/register'
import { canGrant, freeAbilities } from '../extra-actions/register'
import {
  afterEntry,
  card,
  entered,
  here,
  isAsset,
  playable,
  playFrom,
  skip,
  unique,
} from './common'

const handAssets = (s: GameState, by: string, trait: string) =>
  unique(getInvestigator(s, by).hand).filter((code) => isAsset(code, trait))
const enemiesHere = (s: GameState, by: string) => {
  const at = here(s, by)
  return at === null ? [] : enemiesAt(s, at)
}
const enemyChoice = (enemy: { id: string; name: string }, then: Message[]): Choice => ({
  label: 'choice.enemy',
  params: { enemy: enemy.name },
  target: { type: 'enemy', id: enemy.id },
  then,
})

const HOLD = '10026'
const fightRule = (enemy: string): ImmediateActionRule => ({ types: ['fight'], enemy })
const robbed = (s: GameState, by: string) =>
  enemiesHere(s, by).filter((e) => canGrant(s, by, fightRule(e.id)))
registerAdvancedCard({
  code: HOLD,
  parley: true,
  noAttacksOfOpportunity: true,
  canPlay: (s, by) => robbed(s, by).length > 0 && handAssets(s, by, 'Item').length > 0,
  play: (s, by) =>
    ask(
      by,
      robbed(s, by).map((e) => enemyChoice(e, [continuation(HOLD, by, 'item', { enemy: e.id })])),
    ),
  effect: (s, by, step, d) => {
    if (step === 'item')
      return ask(
        by,
        handAssets(s, by, 'Item').map((code) =>
          card('choice.card', code, [
            {
              type: 'TakeImmediateAction',
              investigator: by,
              rule: {
                ...fightRule(String(d.enemy)),
                insteadOfDamage: [continuation(HOLD, by, 'take', { item: code })],
              },
            },
          ]),
        ),
        true,
      )
    return step === 'take' && s.skillTest
      ? [
          playFrom(by, String(d.item), by, 'hand', [], {
            discount: Math.max(0, testMargin(s.skillTest)),
          }),
        ]
      : []
  },
})

const THROW = '10049'
const books = (s: GameState, by: string) =>
  Object.values(s.assets).filter((a) => a.owner === by && isAsset(a.code, 'Tome'))
const thrown = (asset: string, cost: number): BasicEvent => ({
  action: 'fight',
  modifier: cost,
  tags: ['gambit', 'improvised'],
  onSuccess: ({ investigator }, enemy) => [
    continuation(THROW, investigator, 'reward', { asset, enemy: enemy!.id }),
  ],
})
registerAdvancedCard({
  code: THROW,
  fightAction: true,
  noAttacksOfOpportunity: true,
  canPlay: (s, by) => books(s, by).length > 0 && targets(thrown('', 0), s, by).length > 0,
  play: (s, by) =>
    ask(
      by,
      books(s, by).map((a) => ({
        label: 'choice.card',
        params: { card: cardName(a.code) },
        target: { type: 'asset', id: a.id },
        then: [continuation(THROW, by, 'enemy', { asset: a.id })],
      })),
    ),
  effect: (s, by, step, d) => {
    const a = s.assets[String(d.asset)]
    if (!a || a.owner !== by) return []
    if (step === 'enemy') {
      const spec = thrown(a.id, playerCardDef(a.code)?.cost ?? 0)
      return ask(
        by,
        targets(spec, s, by).map((e) =>
          enemyChoice(e, [basicTest(spec, { state: s, investigator: by, code: THROW }, e)]),
        ),
      )
    }
    if (step === 'reward') {
      const enemy = s.enemies[String(d.enemy)]
      return ask(
        by,
        [
          ...(enemy && !enemy.cannotBeEvaded
            ? [
                {
                  label: 'choice.autoEvade',
                  params: { enemy: enemy.name },
                  target: { type: 'enemy' as const, id: enemy.id },
                  then: [{ type: 'EvadeEnemy' as const, enemy: enemy.id, by }],
                },
              ]
            : []),
          {
            label: 'choice.useAfterAttack',
            params: { card: cardName(a.code) },
            target: { type: 'asset', id: a.id },
            then: [
              {
                type: 'AfterCurrentSkillTest',
                then: [continuation(THROW, by, 'use', { asset: a.id })],
              },
            ],
          },
          skip,
        ],
        true,
      )
    }
    if (step !== 'use') return []
    const options = freeAbilities(s, by, (x) => x.id === a.id, true)
    return options.length ? ask(by, [...options, skip], true) : []
  },
})

const SURRENDER = '10070'
const weapons = (s: GameState, by: string) =>
  handAssets(s, by, 'Weapon').filter((code) => playable(s, by, code, { discount: 1 }))
registerAdvancedCard({
  code: SURRENDER,
  parley: true,
  noAttacksOfOpportunity: true,
  canPlay: (s, by) => enemiesHere(s, by).length > 0 && weapons(s, by).length > 0,
  play: (s, by) =>
    ask(
      by,
      enemiesHere(s, by).map((e) =>
        enemyChoice(e, [continuation(SURRENDER, by, 'weapon', { enemy: e.id })]),
      ),
    ),
  effect: (s, by, step, d) => {
    const enemy = String(d.enemy)
    if (step === 'weapon')
      return ask(
        by,
        weapons(s, by).map((code) =>
          card('choice.card', code, [
            playFrom(
              by,
              code,
              by,
              'hand',
              [afterEntry(s, SURRENDER, by, 'attack', code, { enemy })],
              {
                discount: 1,
              },
            ),
          ]),
        ),
        true,
      )
    const weapon = step === 'attack' ? entered(s, by, d) : undefined
    if (!weapon || !s.enemies[enemy]) return []
    const rule: ImmediateActionRule = {
      ...fightRule(enemy),
      asset: weapon.id,
      skill: 'agility',
    }
    return canGrant(s, by, rule)
      ? ask(
          by,
          [
            {
              label: 'choice.fightWithAgility',
              params: { card: cardName(weapon.code), enemy: s.enemies[enemy].name },
              target: { type: 'asset', id: weapon.id },
              then: [{ type: 'TakeImmediateAction', investigator: by, rule }],
            },
            skip,
          ],
          true,
        )
      : []
  },
})
