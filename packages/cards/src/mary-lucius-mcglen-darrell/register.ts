// RR: Investigator Setup, Bless/Curse Tokens, Uses, Limits, Weaknesses, Skill Tests ST.2/ST.4.
import {
  assetTraits,
  enemiesAt,
  getInvestigator,
  getLocation,
  playerCardDef,
  registerInvestigator,
  registerTreachery,
  poolTokensAvailable,
  stuckInPlay,
  testMargin,
  type Asset,
  type GameState,
  type Message,
  type ReactionOption,
  type Treachery,
} from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  mayParticipate,
  registerAdvancedCard as registerPlayerCard,
} from '../advanced-tests/common'
import { add, inBag } from '../bless-curse/cards'

const owned = (s: GameState, by: string) => Object.values(s.assets).filter((a) => a.owner === by)
const usesType = (a: Asset) => playerCardDef(a.code)?.uses?.type
const threat = (by: string, t: Treachery): Message[] => [
  {
    type: 'PlaceTreachery',
    treachery: t.id,
    placement: { type: 'threatArea', investigator: by },
  },
]

// ----- Sister Mary
function registerMary(code: string): boolean {
  if (code === '07001') {
    registerInvestigator({
      code,
      afterOpeningHand: () => add('bless', 2),
      reactions: (s, t, i) =>
        t.type === 'roundEnds' && poolTokensAvailable(s, 'bless') > 0
          ? [
              {
                key: code + ':bless',
                investigator: i.id,
                label: 'ability.addBless',
                params: { card: cardName(code), n: 1 },
                limit: { per: 'round' },
                then: add('bless', 1),
              },
            ]
          : [],
      elderSign: () => ({ modifier: 1, onSuccess: add('bless', 1) }),
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === '07006') {
    registerPlayerCard({
      code,
      reactsWhenDefeated: true,
      // Also damage dealt to others at its controller's location and connecting locations.
      soaksFor: (s, a, who) => {
        if (who === a.owner) return undefined
        const from = getInvestigator(s, a.owner).location,
          to = getInvestigator(s, who).location
        return from !== null &&
          to !== null &&
          (from === to || getLocation(s, from).connections.includes(to))
          ? true
          : undefined
      },
      reactions: (s, t, a) => {
        if (t.type !== 'afterDamageAssigned') return []
        const n = t.dealt.reduce((sum, d) => sum + (d.asset === a.id ? d.damage : 0), 0)
        return n > 0
          ? [
              {
                key: a.id + ':bless',
                investigator: a.owner,
                label: 'ability.addBless',
                params: { card: cardName(code), n },
                ...(s.assets[a.id] ? { target: { type: 'asset' as const, id: a.id } } : {}),
                then: add('bless', n),
              },
            ]
          : []
      },
    })
    return true
  }
  if (code === '07007') {
    const next = (s: GameState, by: string, left: number): Message[] => {
      if (left <= 0) return []
      const horror: Message[] = [
        { type: 'TakeDamage', investigator: by, damage: 0, horror: 1, source: cardName(code) },
        continuation(code, by, 'crisis', { left: left - 1 }),
      ]
      // Without a bless token left to replace or a curse token in the pool, only horror remains.
      if (inBag(s, 'bless') < 1 || poolTokensAvailable(s, 'curse') < 1) return horror
      return ask(
        by,
        [
          {
            label: 'choice.crisisCurse',
            params: { n: left },
            then: [
              { type: 'RemoveChaosTokens', tokens: ['bless'] },
              ...add('curse', 1),
              continuation(code, by, 'crisis', { left: left - 1 }),
            ],
          },
          { label: 'choice.crisisHorror', params: { n: left }, then: horror },
        ],
        true,
      )
    }
    registerPlayerCard({
      code,
      effect: (s, by, step, d) => (step === 'crisis' ? next(s, by, Number(d.left)) : []),
    })
    registerTreachery({ code, revelation: (s, by) => next(s, by, inBag(s, 'bless')) })
    return true
  }
  return false
}

// ----- Lucius Galloway
function registerLucius(code: string): boolean {
  if (code === '11004') {
    registerInvestigator({
      code,
      reactions: (s, t, i) => {
        const test = s.skillTest
        if (
          t.type !== 'afterEvade' ||
          t.investigator !== i.id ||
          !test?.succeeded ||
          test.investigator !== i.id ||
          test.kind.type !== 'evade' ||
          test.kind.enemy !== t.enemy ||
          testMargin(test) < 2 ||
          !i.location ||
          getLocation(s, i.location).clues < 1 ||
          !mayParticipate(s, i.id)
        )
          return []
        return [
          {
            key: code + ':clue',
            investigator: i.id,
            label: 'ability.discoverClue',
            params: { card: cardName(code) },
            limit: { per: 'round' },
            then: [{ type: 'DiscoverClues', investigator: i.id, location: i.location, amount: 1 }],
          },
        ]
      },
      elderSign: (s, i) => ({ modifier: i.location ? enemiesAt(s, i.location).length : 0 }),
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === '11005') {
    const used = (a: Asset) => 'verse:' + a.id
    registerPlayerCard({
      code,
      reactions: (_s, t, a) =>
        t.type === 'afterRevealStep' && t.investigator === a.owner && a.uses > 0
          ? [
              {
                key: a.id + ':verse',
                investigator: a.owner,
                label: 'ability.bookOfVerse',
                target: { type: 'asset', id: a.id },
                then: [
                  { type: 'SpendUses', asset: a.id, amount: 1 },
                  { type: 'MarkTestAbility', key: used(a) },
                ],
              },
            ]
          : [],
      skillModifier: (_s, a, t) => t.usedAbilities?.filter((key) => key === used(a)).length ?? 0,
      forced: (s, t, a) => {
        // Replenish: back to its printed uses, never above them.
        if (t.type === 'afterDiscoverClues' && t.investigator === a.owner && t.firstThisRound) {
          const missing = (playerCardDef(code)!.uses?.count ?? 1) - a.uses
          return missing > 0 ? [{ type: 'AddUses', asset: a.id, amount: missing }] : []
        }
        return t.type === 'afterSkillTest' &&
          t.investigator === a.owner &&
          t.succeeded &&
          t.margin === 0 &&
          s.skillTest?.usedAbilities?.includes(used(a))
          ? [{ type: 'DrawCards', investigator: a.owner, amount: 1 }]
          : []
      },
    })
    return true
  }
  if (code === '11006') {
    registerPlayerCard({ code })
    registerTreachery({
      code,
      revelation: (_s, by, t) => threat(by, t),
      forced: (_s, t, self) =>
        self.placement.type === 'threatArea' &&
        t.type === 'afterDiscoverClues' &&
        t.investigator === self.placement.investigator &&
        t.firstThisTurn
          ? [
              {
                type: 'TakeDamage',
                investigator: t.investigator,
                damage: 0,
                horror: 1,
                source: cardName(code),
              },
              { type: 'ShuffleTreacheryIntoDeck', treachery: self.id },
            ]
          : [],
    })
    return true
  }
  return false
}

// ----- Michael McGlen
function registerMcGlen(code: string): boolean {
  if (code === '11011') {
    registerInvestigator({
      code,
      reactions: (s, t, i) =>
        t.type === 'afterUsesSpent' &&
        t.amount > 0 &&
        t.asset.owner === i.id &&
        usesType(t.asset) === 'ammo' &&
        assetTraits(t.asset).includes('Firearm') &&
        mayParticipate(s, i.id)
          ? [
              {
                key: code + ':ammo:' + t.asset.id,
                investigator: i.id,
                label: 'ability.mcglenAmmo',
                params: { card: cardName(t.asset.code) },
                limit: { per: 'round' },
                then: [{ type: 'GainResources', investigator: i.id, amount: 1 }],
              },
            ]
          : [],
      elderSign: (s, i) => {
        const firearms = owned(s, i.id).filter(
          (a) => usesType(a) === 'ammo' && assetTraits(a).includes('Firearm'),
        )
        return {
          modifier: 2,
          immediate: firearms.length
            ? ask(
                i.id,
                [
                  ...firearms.map((a) => ({
                    label: 'choice.mcglenAmmo',
                    params: { card: cardName(a.code) },
                    target: { type: 'asset' as const, id: a.id },
                    then: [{ type: 'AddUses' as const, asset: a.id, amount: 1 }],
                  })),
                  { label: 'choice.skip', then: [] },
                ],
                true,
              )
            : [],
        }
      },
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === '11012') {
    registerPlayerCard({
      code,
      restrictedSlots: [{ slot: 'hand', count: 2, trait: 'Firearm' }],
      reactions: (_s, t, a) =>
        t.type === 'afterPlayAsset' && t.asset === a.id && t.investigator === a.owner
          ? [
              {
                key: a.id + ':search',
                investigator: a.owner,
                label: 'choice.slotSearch',
                params: { card: cardName(code) },
                then: [
                  {
                    type: 'SearchDeck',
                    investigator: a.owner,
                    top: 9,
                    traits: ['Firearm'],
                    to: 'hand',
                    optional: true,
                  },
                ],
              },
            ]
          : [],
    })
    return true
  }
  if (code === '11013') {
    registerPlayerCard({ code })
    registerTreachery({
      code,
      revelation: (s, by, t) => {
        const firearms = owned(s, by).filter(
          (a) => assetTraits(a).includes('Firearm') && !stuckInPlay(s, a),
        )
        return firearms.length
          ? firearms.map((a) => ({ type: 'ShuffleAssetIntoDeck', asset: a.id }))
          : [
              {
                type: 'TakeDamage',
                investigator: by,
                damage: 1,
                horror: 0,
                source: cardName(code),
              },
              { type: 'ShuffleTreacheryIntoDeck', treachery: t.id },
            ]
      },
    })
    return true
  }
  return false
}

// ----- Darrell Simmons
/** Evidence on an asset: its uses, or a counter on assets without evidence of their own. */
const evidence = (a: Asset) =>
  (usesType(a) === 'evidence' ? a.uses : 0) + Number(a.abilityState?.evidence ?? 0)
const setEvidence = (a: Asset, n: number): Message => ({
  type: 'SetAssetAbilityState',
  asset: a.id,
  values: { evidence: n },
})
const loose = (a: Asset) => Number(a.abilityState?.evidence ?? 0)
const removeOne = (a: Asset, spent: boolean): Message =>
  loose(a) > 0
    ? setEvidence(a, loose(a) - 1)
    : { type: spent ? 'SpendUses' : 'RemoveUses', asset: a.id, amount: 1 }

type Holder = { type: 'enemy' | 'treachery'; id: string; name: string; n: number }
/** Enemies and treacheries with evidence at that location, or not at any location. */
export function evidenceSources(s: GameState, location: string): Holder[] {
  const near = (where: string | null | undefined) => !where || where === location
  const placed = (t: Treachery) => {
    switch (t.placement.type) {
      case 'location':
        return t.placement.location
      case 'threatArea':
        return getInvestigator(s, t.placement.investigator).location
      case 'enemy':
        return s.enemies[t.placement.enemy]?.location
      default:
        return null
    }
  }
  return [
    ...Object.values(s.enemies)
      .filter((e) => (e.evidence ?? 0) > 0 && near(e.location))
      .map((e) => ({ type: 'enemy' as const, id: e.id, name: e.name, n: e.evidence! })),
    ...Object.values(s.treacheries)
      .filter((t) => (t.evidence ?? 0) > 0 && near(placed(t)))
      .map((t) => ({ type: 'treachery' as const, id: t.id, name: t.name, n: t.evidence! })),
  ]
}

function registerDarrell(code: string): boolean {
  if (code === '09015') {
    registerInvestigator({
      code,
      startingAssets: ['09016'],
      fastOptions: (s, i): ReactionOption[] => {
        const test = s.skillTest
        if (
          !test ||
          test.succeeded !== null ||
          i.location === null ||
          getInvestigator(s, test.investigator).location !== i.location ||
          test.usedAbilities?.includes(code) ||
          !mayParticipate(s, i.id)
        )
          return []
        return owned(s, i.id)
          .filter((a) => evidence(a) > 0)
          .map((a) => ({
            key: code + ':' + a.id,
            investigator: i.id,
            label: 'ability.darrellEvidence',
            params: { card: cardName(a.code) },
            target: { type: 'asset', id: a.id },
            then: [
              removeOne(a, true),
              { type: 'MarkTestAbility', key: code },
              { type: 'ModifySkillTest', difficultyDelta: -2 },
            ],
          }))
      },
      elderSign: (s, i) => ({
        modifier: 1,
        immediate: ask(
          i.id,
          owned(s, i.id).map((a) => ({
            label: 'choice.darrellEvidence',
            params: { card: cardName(a.code) },
            target: { type: 'asset' as const, id: a.id },
            then: [
              usesType(a) === 'evidence'
                ? { type: 'AddUses' as const, asset: a.id, amount: 1 }
                : setEvidence(a, loose(a) + 1),
            ],
          })),
        ),
      }),
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === '09016') {
    const move = (s: GameState, by: string, self: string, location: string, left: number) => {
      const from = evidenceSources(s, location)
      const total = from.reduce((n, h) => n + h.n, 0)
      if (left <= 0 || !total || !s.assets[self]) return []
      const one = (h: Holder): Message => ({
        type: 'MoveEvidence',
        from: { type: h.type, id: h.id },
        to: self,
      })
      if (total <= left) return from.flatMap((h) => Array.from({ length: h.n }, () => one(h)))
      return ask(
        by,
        from.map((h) => ({
          label: 'choice.moveEvidence',
          params: { card: h.name, n: left },
          target: { type: h.type, id: h.id },
          then: [one(h), continuation(code, by, 'move', { self, location, left: left - 1 })],
        })),
      )
    }
    registerPlayerCard({
      code,
      observesTreacheryEntry: true,
      reactions: (s, t, a) => {
        if (t.type === 'enemySpawned' || t.type === 'treacheryEntersPlay') {
          const on =
            t.type === 'enemySpawned'
              ? { type: 'enemy' as const, id: t.enemy }
              : { type: 'treachery' as const, id: t.treachery }
          const card = on.type === 'enemy' ? s.enemies[on.id] : s.treacheries[on.id]
          return card && !a.exhausted
            ? [
                {
                  key: a.id + ':place:' + on.id,
                  investigator: a.owner,
                  label: 'ability.kodakPlace',
                  params: { card: card.name },
                  target: { type: 'asset', id: a.id },
                  then: [
                    { type: 'ExhaustAsset', asset: a.id },
                    { type: 'PlaceEvidence', on },
                  ],
                },
              ]
            : []
        }
        return t.type === 'afterDiscoverClues' &&
          t.investigator === a.owner &&
          (t.amount ?? 1) > 0 &&
          evidenceSources(s, t.location).length
          ? [
              {
                key: a.id + ':move',
                investigator: a.owner,
                label: 'ability.kodakMove',
                target: { type: 'asset', id: a.id },
                then: [
                  continuation(code, a.owner, 'move', {
                    self: a.id,
                    location: t.location,
                    left: t.amount ?? 1,
                  }),
                ],
              },
            ]
          : []
      },
      effect: (s, by, step, d) =>
        step === 'move' ? move(s, by, String(d.self), String(d.location), Number(d.left)) : [],
    })
    return true
  }
  if (code === '09017') {
    const next = (s: GameState, by: string, left: number): Message[] => {
      const from = owned(s, by).filter((a) => evidence(a) > 0)
      if (left <= 0) return []
      if (!from.length)
        return [
          { type: 'TakeDamage', investigator: by, damage: 0, horror: left, source: cardName(code) },
        ]
      return ask(
        by,
        from.map((a) => ({
          label: 'choice.removeEvidence',
          params: { card: cardName(a.code), n: left },
          target: { type: 'asset' as const, id: a.id },
          then: [removeOne(a, false), continuation(code, by, 'film', { left: left - 1 })],
        })),
      )
    }
    registerPlayerCard({
      code,
      effect: (s, by, step, d) => (step === 'film' ? next(s, by, Number(d.left)) : []),
    })
    registerTreachery({ code, revelation: (s, by) => next(s, by, 4) })
    return true
  }
  return false
}

export function registerProfileCard(code: string): void {
  if (![registerMary, registerLucius, registerMcGlen, registerDarrell].some((f) => f(code)))
    throw new Error('Unreviewed investigator card ' + code)
}
