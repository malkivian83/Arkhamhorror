// RR: Customizable, Uses, Fight, Slots, Limits, Cancel. Hunter's Armor, Runic Axe, Custom Modifications.
import {
  attackBlocked,
  engagedEnemies,
  enemiesAt,
  getInvestigator,
  isMassive,
  playerCardDef,
  shroudOf,
  testMargin,
  type Choice,
  type GameState,
  type InvestigatorId,
  type Message,
} from '@lcg/engine'
import { exhaust, option, registerAdvancedCard, spend } from '../advanced-tests/common'
import { registerUpgrade } from '../attached-upgrades/register'
import { ask, attackable, cardName, continuation, moveChoices } from '../dunwich-pilot/effects'
import { fromTreachery, has, hereOf, list, type Data } from './common'

const ARMOR = '09021'
registerAdvancedCard({
  code: ARMOR,
  soaksFor: (s, self, who) =>
    has(self, 'protectiveRunes') &&
    hereOf(s, who) !== null &&
    hereOf(s, who) === hereOf(s, self.owner)
      ? true
      : undefined,
  reactions: (s, t, self) => {
    if (
      t.type !== 'afterDamageAssigned' ||
      self.exhausted ||
      !t.dealt.some((d) => d.asset === self.id && d.damage + d.horror > 0)
    )
      return []
    const enemy = t.enemy ? s.enemies[t.enemy] : undefined
    return [
      ...(has(self, 'hexdrinker') && !t.enemy && fromTreachery(s, t.source)
        ? [
            option(
              self,
              [exhaust(self), { type: 'DrawCards', investigator: self.owner, amount: 1 }],
              ':hex',
            ),
          ]
        : []),
      ...(has(self, 'armorOfThorns') && enemy
        ? [
            option(
              self,
              [
                exhaust(self),
                {
                  type: 'DamageEnemy',
                  enemy: enemy.id,
                  amount: 1,
                  by: self.owner,
                  source: { code: ARMOR },
                },
              ],
              ':thorns',
            ),
          ]
        : []),
    ]
  },
})

const AXE = '09022'
/** Inscription → option that adds it (the first two are printed on the card). */
const INSCRIPTIONS: Record<string, string | null> = {
  accuracy: null,
  power: null,
  glory: 'inscriptionGlory',
  elders: 'inscriptionElders',
  hunt: 'inscriptionHunt',
  fury: 'inscriptionFury',
}
const axe = (by: InvestigatorId, step: string, d: Data) => continuation(AXE, by, step, d)
const engageable = (s: GameState, by: InvestigatorId) => {
  const here = hereOf(s, by)
  return here === null
    ? []
    : enemiesAt(s, here).filter((e) => e.engagedWith !== by && !e.global && !isMassive(s, e))
}
const target = (s: GameState, by: InvestigatorId) =>
  attackable(s, by).filter((e) => !attackBlocked(s, by, e, AXE))
const hunt = (s: GameState, by: InvestigatorId): Choice[] => [
  ...moveChoices(s, by),
  ...engageable(s, by).map((e): Choice => ({
    label: 'choice.axeEngage',
    params: { enemy: e.name },
    target: { type: 'enemy', id: e.id },
    then: [{ type: 'EngageEnemy', enemy: e.id, investigator: by }],
  })),
]
registerAdvancedCard({
  code: AXE,
  forced: (_s, t, self): Message[] => {
    const amount = Math.min(has(self, 'saga') ? 2 : 1, 4 - self.uses)
    return t.type === 'roundBegins' && amount > 0
      ? [{ type: 'AddUses', asset: self.id, amount }]
      : []
  },
  abilities: (s, self, by) => {
    if (self.owner !== by) return []
    const ability = {
      label: 'ability.fightWith',
      actions: 1,
      actionKind: 'fight' as const,
      provokes: false,
    }
    return [
      ...target(s, by).map((e) => ({
        ...ability,
        key: self.id + ':fight',
        params: { card: cardName(AXE), enemy: e.name },
        target: { type: 'enemy' as const, id: e.id },
        then: [axe(by, 'imbue', { asset: self.id, enemy: e.id })],
      })),
      // Hunt can bring the target of the attack within reach.
      ...(!target(s, by).length &&
      self.uses > 0 &&
      has(self, 'inscriptionHunt') &&
      hunt(s, by).length
        ? [
            {
              ...ability,
              key: self.id + ':fight',
              label: 'ability.axeHunt',
              params: { card: cardName(AXE) },
              then: [axe(by, 'imbue', { asset: self.id, enemy: '' })],
            },
          ]
        : []),
    ]
  },
  effect: (s, by, step, d) => {
    const self = s.assets[String(d.asset)]
    if (step === 'glory') {
      const i = getInvestigator(s, by)
      return ask(
        by,
        [
          {
            label: 'choice.glory_draw',
            then: [{ type: 'DrawCards', investigator: by, amount: 1 }],
          },
          ...(['damage', 'horror'] as const)
            .filter((kind) => i[kind] > 0)
            .map((kind): Choice => ({
              label: 'choice.glory_' + kind,
              then: [
                { type: 'Heal', investigator: by, damage: 0, horror: 0, [kind]: 1, healer: by },
              ],
            })),
        ],
        true,
      )
    }
    if (step === 'success') {
      const here = hereOf(s, by)
      const messages: Message[] = []
      if (here !== null && s.skillTest && testMargin(s.skillTest) >= shroudOf(s, here))
        for (let n = 0; n < Number(d.elders); n++)
          messages.push({ type: 'DiscoverClues', investigator: by, amount: 1, location: here })
      for (let n = 0; n < Number(d.fury); n++)
        messages.push(
          ...engagedEnemies(s, by)
            .filter((e) => e.id !== d.enemy)
            .map((e): Message => ({
              type: 'DamageEnemy',
              enemy: e.id,
              amount: 1,
              by,
              source: { code: AXE },
            })),
        )
      return messages
    }
    if (step === 'hunt') return ask(by, hunt(s, by), true)
    if (!self) return []
    const picks = list(d.picks)
    if (step === 'attack') {
      const n = (key: string) => picks.filter((p) => p === key).length
      const attack = (id: string): Message[] => {
        const enemy = s.enemies[id]
        return enemy
          ? [
              {
                type: 'BeginSkillTest',
                investigator: by,
                source: self.id,
                effectSource: AXE,
                skill: 'combat',
                difficulty: enemy.fight,
                modifier: 1 + 2 * n('accuracy'),
                kind: {
                  type: 'fight',
                  enemy: enemy.id,
                  ...(n('power') ? { extraDamage: n('power') } : {}),
                  ...(n('glory')
                    ? { onDefeat: Array.from({ length: n('glory') }, () => axe(by, 'glory', {})) }
                    : {}),
                  ...(n('elders') || n('fury')
                    ? {
                        onSuccess: [
                          axe(by, 'success', {
                            elders: n('elders'),
                            fury: n('fury'),
                            enemy: enemy.id,
                          }),
                        ],
                      }
                    : {}),
                },
              },
            ]
          : []
      }
      const enemies = target(s, by)
      return enemies.some((e) => e.id === d.enemy)
        ? attack(String(d.enemy))
        : ask(
            by,
            enemies.map((e) => ({
              label: 'choice.enemy',
              params: { enemy: e.name },
              target: { type: 'enemy', id: e.id },
              then: attack(e.id),
            })),
          )
    }
    if (step !== 'imbue') return []
    const cap = has(self, 'ancientPower') ? 3 : 1
    const open = String(d.open ?? '')
    const known = Object.entries(INSCRIPTIONS)
      .filter(
        ([key, needs]) =>
          (needs === null || has(self, needs)) && picks.filter((p) => p === key).length < cap,
      )
      .map(([key]) => key)
      .filter((key) => key !== 'hunt' || hunt(s, by).length > 0)
    const imbue = (key: string, free: boolean): Choice => ({
      label: 'choice.axe_' + key,
      params: { n: free ? 0 : 1 },
      then: [
        ...(free ? [] : [spend(self)]),
        ...(key === 'hunt' ? [axe(by, 'hunt', { asset: self.id })] : []),
        axe(by, 'imbue', {
          asset: self.id,
          enemy: d.enemy ?? '',
          picks: JSON.stringify([...picks, key]),
          open: free || !has(self, 'scriptweaver') ? '' : key,
        }),
      ],
    })
    const choices = [
      ...(open ? known.filter((key) => key !== open).map((key) => imbue(key, true)) : []),
      ...(self.uses > 0 ? known.map((key) => imbue(key, false)) : []),
    ]
    const attack = axe(by, 'attack', { asset: self.id, enemy: d.enemy ?? '', picks: d.picks ?? '' })
    return choices.length
      ? ask(by, [{ label: 'choice.axeAttack', then: [attack] }, ...choices], true)
      : [attack]
  },
})

const MODS = '09023'
registerUpgrade(MODS, 'Firearm', {
  limitPerAsset: true,
  behavior: {
    attachedAttackSkill: (u) => (has(u, 'extendedStock') ? 2 : 0),
    attachedAttackDamage: (_s, test, u) =>
      has(u, 'quicksilverBullets') && testMargin(test) >= 3 ? 1 : 0,
    attachedSparesOthers: (u) => has(u, 'notchedSight'),
    afterHostUpgraded: (host, n, code) =>
      has(host.upgrades![n]!, 'counterbalance') &&
      code !== MODS &&
      playerCardDef(code)?.traits.includes('Upgrade')
        ? [{ type: 'DrawCards', investigator: host.upgrades![n]!.owner, amount: 1 }]
        : [],
    // "By another event": the ammo it places is its own, so it never triggers itself.
    afterHostUsesByEvent: (host, n, event) =>
      has(host.upgrades![n]!, 'extendedMagazine') &&
      event !== MODS &&
      playerCardDef(host.code)?.uses?.type === 'ammo'
        ? [{ type: 'AddUses', asset: host.id, amount: 1, effectSource: MODS }]
        : [],
    attachedReactions: (s, t, host, index) =>
      t.type === 'whenRevealChaosToken' &&
      t.investigator === host.owner &&
      t.token !== 'autoFail' &&
      s.skillTest?.source === host.id &&
      s.skillTest.kind.type === 'fight' &&
      !host.upgrades![index]!.exhausted
        ? [
            {
              key: `upgrade:${host.id}:${index}:${MODS}`,
              investigator: host.owner,
              label: 'ability.advancedTest',
              params: { card: cardName(MODS) },
              target: { type: 'asset', id: host.id },
              then: [
                { type: 'ExhaustUpgrade', asset: host.id, index },
                { type: 'CancelRevealedToken', redraw: true },
              ],
            },
          ]
        : [],
  },
})
