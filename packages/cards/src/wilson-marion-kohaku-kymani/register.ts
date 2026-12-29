// RR: Costs, Attach To, Evade, Bless/Curse, Prey, Weaknesses, Additional Actions, Slots, Limits.
import {
  assetTraits,
  availableActions,
  canPlayByEffect,
  enemiesAt,
  enemyMaxHealth,
  getInvestigator,
  isMassive,
  limitTitleReached,
  playableHand,
  playerCardBehavior,
  playerCardDef,
  poolTokensAvailable,
  registerEnemy,
  registerInvestigator,
  registerTreachery,
  skillValueFor,
  stuckInPlay,
  testMargin,
  turnActionTiming,
  uniqueAssetInPlay,
  updateInvestigator,
  type Asset,
  type Choice,
  type Enemy,
  type EnemyCard,
  type GameState,
  type Message,
  type ReactionOption,
  type Treachery,
  type TreacheryBehavior,
} from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  exhaust,
  mayParticipate,
  registerAdvancedCard as registerPlayerCard,
} from '../advanced-tests/common'
import { registerUpgrade } from '../attached-upgrades/register'
import { add, inBag } from '../bless-curse/cards'
import { isAsset, outside, skip, unique } from '../borrowed-plays/common'
import { canGrant } from '../extra-actions/register'

const threat = (code: string, b: Omit<TreacheryBehavior, 'code' | 'revelation'>) => {
  registerTreachery({
    ...b,
    code,
    revelation: (_s, by, self) => [
      {
        type: 'PlaceTreachery',
        treachery: self.id,
        placement: { type: 'threatArea', investigator: by },
      },
    ],
  })
}
const discard = (self: Treachery): Message => ({ type: 'DiscardTreachery', treachery: self.id })
const isEvent = (code: string) => playerCardDef(code)?.type === 'event'

// ----- Wilson Richards
const WILSON = '10001'
const AD_HOC = '10002'
const isTool = (code: string) => isAsset(code, 'Tool')
/** Tool assets in play and in hand that may trade places. */
const swaps = (s: GameState, by: string): { out: Asset; into: string }[] =>
  Object.values(s.assets)
    .filter(
      (a) =>
        a.owner === by &&
        (a.originalOwner ?? by) === by &&
        assetTraits(a).includes('Tool') &&
        playerCardDef(a.code)?.cost !== undefined &&
        !stuckInPlay(s, a),
    )
    .flatMap((out) => {
      const { [out.id]: _gone, ...assets } = s.assets
      const without: GameState = { ...s, assets }
      return unique(getInvestigator(s, by).hand)
        .filter(
          (code) =>
            isTool(code) &&
            playerCardDef(code)!.cost !== undefined &&
            playerCardDef(code)!.cost! <= playerCardDef(out.code)!.cost! &&
            !uniqueAssetInPlay(without, code) &&
            !limitTitleReached(without, by, code) &&
            !playerCardBehavior(code)?.cannotEnterPlay?.(without, by),
        )
        .map((into) => ({ out, into }))
    })
/** Cards in hand whose [action] abilities Ad Hoc could resolve. */
const improvised = (s: GameState, by: string) =>
  unique(getInvestigator(s, by).hand).filter(
    (code) => isAsset(code, 'Tool', 'Weapon') && outside(s, by, code, false, []).length > 0,
  )

function registerWilson(code: string): boolean {
  if (code === WILSON) {
    registerInvestigator({
      code,
      playedCardCostModifier: (s, i, card) =>
        isTool(card) && !(i.roundPlays?.round === s.round && i.roundPlays.codes.some(isTool))
          ? -1
          : 0,
      skillModifier: (s, _i, t) => {
        const asset = t.source ? (s.assets[t.source] ?? t.sourceSnapshot) : undefined
        return asset && assetTraits(asset).includes('Tool') ? 1 : 0
      },
      elderSign: (s, i) => {
        const options = swaps(s, i.id)
        return {
          modifier: 0,
          immediate: options.length
            ? ask(
                i.id,
                [
                  ...options.map(({ out, into }): Choice => ({
                    label: 'choice.swapTools',
                    params: { card: cardName(out.code), other: cardName(into) },
                    target: { type: 'asset', id: out.id },
                    then: [
                      { type: 'ReturnAssetToHand', asset: out.id },
                      { type: 'PutAssetIntoPlay', investigator: i.id, code: into, fromHand: true },
                    ],
                  })),
                  skip,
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
  if (code === AD_HOC) {
    registerUpgrade(code, ['Tool', 'Weapon'], {
      behavior: {
        afterHostAction: (host, n) => [
          continuation(AD_HOC, host.upgrades![n]!.owner, 'offer', { asset: host.id }),
        ],
        effect: (s, by, step, d) => {
          if (step === 'resolve') return ask(by, outside(s, by, String(d.card), false, []), true)
          const host = s.assets[String(d.asset)]
          const index =
            host?.upgrades?.findIndex((u) => u.code === AD_HOC && u.owner === by && !u.exhausted) ??
            -1
          const cards = improvised(s, by)
          if (step !== 'offer' || index < 0 || !cards.length || !mayParticipate(s, by)) return []
          return ask(
            by,
            [
              ...cards.map((card): Choice => ({
                label: 'choice.adHoc',
                params: { card: cardName(card) },
                then: [
                  { type: 'ExhaustUpgrade', asset: host!.id, index },
                  { type: 'DiscardFromHand', investigator: by, card },
                  continuation(AD_HOC, by, 'resolve', { card }),
                ],
              })),
              skip,
            ],
            true,
          )
        },
      },
    })
    return true
  }
  if (code === '10003') {
    registerPlayerCard({ code })
    threat(code, {
      skillBase: (s, self, t) => {
        const asset = t.source ? (s.assets[t.source] ?? t.sourceSnapshot) : undefined
        return t.investigator === self.owner &&
          asset &&
          !asset.virtual &&
          asset.owner === self.owner
          ? 0
          : undefined
      },
      abilities: (_s, self) => [
        {
          key: self.id + ':discard',
          label: 'ability.discardTreachery',
          params: { card: self.name },
          target: { type: 'treachery', id: self.id },
          actions: 2,
          provokes: true,
          then: [discard(self)],
        },
      ],
    })
    return true
  }
  return false
}

// ----- Marion Tavares
const MARION = '11001'
const MYSELF = '11003'
/** Events that may be chosen to be discarded (RR Weakness: not weaknesses). */
const spareEvents = (s: GameState, by: string) =>
  getInvestigator(s, by).hand.filter((c) => isEvent(c) && !playerCardDef(c)?.weakness)

function registerMarion(code: string): boolean {
  if (code === MARION) {
    registerInvestigator({
      code,
      slotModifier: { hand: -1 },
      observesEventPlay: true,
      reactions: (s, t, i) =>
        t.type === 'afterEventPlayed' &&
        t.investigator === i.id &&
        turnActionTiming(s, i.id) !== null &&
        mayParticipate(s, i.id)
          ? [
              {
                key: MARION + ':event',
                investigator: i.id,
                label: 'ability.marionEvent',
                limit: { per: 'round' },
                then: [
                  { type: 'DrawCards', investigator: i.id, amount: 1 },
                  continuation(MARION, i.id, 'another', { played: t.code }),
                ],
              },
            ]
          : [],
      elderSign: (_s, i) => ({
        modifier: 1,
        immediate: [
          {
            type: 'SearchDeck',
            investigator: i.id,
            top: 3,
            traits: [],
            to: 'hand',
            cardType: 'event',
            anyCard: true,
            includeWeaknesses: true,
            drawFound: true,
          },
        ],
      }),
    })
    registerPlayerCard({
      code,
      effect: (s, by, step, d) => {
        const events = unique(playableHand(s, by)).filter(
          (c) =>
            isEvent(c) &&
            cardName(c) !== cardName(String(d.played)) &&
            canPlayByEffect(s, by, c, 'hand'),
        )
        return step === 'another' && events.length
          ? ask(
              by,
              [
                ...events.map((c): Choice => ({
                  label: 'ability.playCard',
                  params: { card: cardName(c) },
                  target: { type: 'hand', code: c },
                  then: [{ type: 'PlayCard', investigator: by, code: c, byEffect: true }],
                })),
                skip,
              ],
              true,
            )
          : []
      },
    })
    return true
  }
  if (code === '11002') {
    registerPlayerCard({
      code,
      observesCommitCopies: true,
      afterCommittedTest: (_s, t, success, by, copy) =>
        success &&
        t.investigator === by &&
        !!t.effectSource &&
        isEvent(t.effectSource) &&
        copy?.id !== undefined
          ? ask(
              by,
              [
                {
                  label: 'choice.determinedReturn',
                  params: { card: cardName('11002') },
                  then: [{ type: 'ReturnCommittedAfterTest', commitId: copy.id }],
                },
                skip,
              ],
              true,
            )
          : [],
    })
    return true
  }
  if (code === MYSELF) {
    const pay = (s: GameState, self: Treachery, by: string): ReactionOption[] => {
      if (self.placement.type !== 'threatArea' || !mayParticipate(s, by)) return []
      const at = getInvestigator(s, self.placement.investigator).location
      return at !== null && getInvestigator(s, by).location === at && spareEvents(s, by).length >= 3
        ? [
            {
              key: self.id + ':events:' + by,
              investigator: by,
              label: 'ability.discardThreeEvents',
              params: { card: self.name },
              target: { type: 'treachery', id: self.id },
              then: [continuation(MYSELF, by, 'pay', { left: 3, treachery: self.id })],
            },
          ]
        : []
    }
    registerPlayerCard({
      code,
      effect: (s, by, _step, d) => {
        const left = Number(d.left)
        if (left < 1) return [{ type: 'DiscardTreachery', treachery: String(d.treachery) }]
        return ask(
          by,
          unique(spareEvents(s, by)).map((c) => ({
            label: 'choice.discardEvent',
            params: { card: cardName(c), n: left },
            target: { type: 'hand' as const, code: c },
            then: [
              { type: 'DiscardFromHand' as const, investigator: by, card: c },
              continuation(MYSELF, by, 'pay', { ...d, left: left - 1 }),
            ],
          })),
        )
      },
    })
    threat(code, {
      playCosts: (_s, self, by, card) =>
        self.placement.type === 'threatArea' && self.placement.investigator === by && isEvent(card)
          ? [{ type: 'TakeDamage', investigator: by, damage: 0, horror: 1, source: self.name }]
          : [],
      fastOptions: (s, self) =>
        s.investigators.filter((i) => !i.eliminated).flatMap((i) => pay(s, self, i.id)),
    })
    return true
  }
  return false
}

// ----- Kōhaku Narukami
const KOHAKU = '10012'
const POOL = ['bless', 'curse'] as const
const turnChoices = (s: GameState, by: string): Choice[] => {
  const bless = inBag(s, 'bless'),
    curse = inBag(s, 'curse')
  return [
    ...POOL.filter(
      (t) => (t === 'bless' ? bless <= curse : curse <= bless) && poolTokensAvailable(s, t) > 0,
    ).map((t): Choice => ({ label: 'choice.kohakuAdd.' + t, then: add(t, 1) })),
    ...(bless >= 2 && curse >= 2
      ? [
          {
            label: 'choice.kohakuAction',
            then: [
              {
                type: 'RemoveChaosTokens' as const,
                tokens: ['bless' as const, 'bless' as const, 'curse' as const, 'curse' as const],
              },
              { type: 'GainActions' as const, investigator: by, amount: 1 },
            ],
          },
        ]
      : []),
  ]
}
const YUREI: EnemyCard = {
  kind: 'enemy',
  code: '10014',
  name: cardName('10014'),
  traits: ['Monster', 'Geist'],
  prey: { type: 'only', investigator: KOHAKU },
  fight: 2,
  health: 2,
  evade: 2,
  damage: 0,
  horror: 2,
  keywords: ['aloof', 'elusive', 'hunter'],
}

function registerKohaku(code: string): boolean {
  if (code === KOHAKU) {
    registerInvestigator({
      code,
      reactions: (s, t, i) =>
        t.type === 'turnBegins' &&
        t.investigator === i.id &&
        mayParticipate(s, i.id) &&
        turnChoices(s, i.id).length
          ? [
              {
                key: KOHAKU + ':turn',
                investigator: i.id,
                label: 'ability.kohakuTurn',
                limit: { per: 'turn' },
                then: ask(i.id, turnChoices(s, i.id), true),
              },
            ]
          : [],
      elderSign: () => ({ modifier: 2, immediate: [...add('bless', 1), ...add('curse', 1)] }),
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === '10013') {
    registerPlayerCard({
      code,
      wouldRevealForOthers: true,
      wouldRevealOptions: (s, a) => {
        const bless = inBag(s, 'bless'),
          curse = inBag(s, 'curse')
        if (a.exhausted || !mayParticipate(s, a.owner)) return []
        return POOL.filter((t) =>
          t === 'bless' ? bless > 0 && bless >= curse : curse > 0 && curse >= bless,
        ).map((t) => ({
          key: a.id + ':myth:' + t,
          investigator: a.owner,
          label: 'ability.livingMyths.' + t,
          params: { card: cardName(code) },
          target: { type: 'asset' as const, id: a.id },
          then: [
            exhaust(a),
            {
              type: 'ReplaceNextTokenReveal' as const,
              replacement: { investigator: a.owner, reveal: 1, search: t, source: a.id },
            },
          ],
        }))
      },
    })
    return true
  }
  if (code === '10014') {
    registerPlayerCard({ code, enemy: YUREI })
    registerEnemy({
      code,
      forced: (s, t, self) => {
        const key = self.id + ':yurei'
        return t.type === 'afterRevealChaosToken' &&
          (t.token === 'bless' || t.token === 'curse') &&
          s.skillTest &&
          !s.skillTest.usedAbilities?.includes(key) &&
          !self.exhausted &&
          getInvestigator(s, s.skillTest.investigator).location === self.location
          ? [
              { type: 'MarkTestAbility', key },
              {
                type: 'EnemyAttack',
                enemy: self.id,
                investigator: t.investigator,
                exhaustAfter: false,
              },
            ]
          : []
      },
    })
    return true
  }
  return false
}

// ----- Kymani Jones
const KYMANI = '09008'
const HOOK = '09009'
const FLETCHER = '09010'
const HOOK_ACTIONS = ['engage', 'evade', 'investigate', 'move']
const elite = (e: Enemy) => !!e.traits?.includes('Elite')
const exhaustedHere = (s: GameState, by: string) => {
  const here = getInvestigator(s, by).location
  return here === null ? [] : enemiesAt(s, here).filter((e) => e.exhausted && !e.global)
}
const evading = (s: GameState, by: string) => {
  const t = s.skillTest
  return t?.investigator === by && t.kind.type === 'evade' ? s.enemies[t.kind.enemy] : undefined
}
/** One of the hook's basic actions could be taken now, whatever their number left. */
const hookUsable = (s: GameState, by: string) =>
  availableActions(
    updateInvestigator(s, by, (i) => ({ ...i, actionsRemaining: 2 })),
    by,
  ).some((a) => HOOK_ACTIONS.includes(a.kind))

function registerKymani(code: string): boolean {
  if (code === KYMANI) {
    const key = KYMANI + ':evade'
    registerInvestigator({
      code,
      fastOptions: (s, i) =>
        mayParticipate(s, i.id) && i.etherealRound !== s.round
          ? exhaustedHere(s, i.id)
              .filter((e) => e.engagedWith !== i.id && !isMassive(s, e))
              .map((e) => ({
                key: KYMANI + ':engage:' + e.id,
                investigator: i.id,
                label: 'ability.kymaniEngage',
                params: { enemy: e.name },
                target: { type: 'enemy' as const, id: e.id },
                then: [{ type: 'EngageEnemy' as const, enemy: e.id, investigator: i.id }],
              }))
          : [],
      reactions: (s, t, i) => {
        const e = evading(s, i.id)
        return t.type === 'afterSkillTestInitiated' &&
          t.investigator === i.id &&
          e?.exhausted &&
          !elite(e) &&
          !s.skillTest!.usedAbilities?.includes(key)
          ? [
              {
                key,
                investigator: i.id,
                label: 'ability.kymaniEvade',
                params: { enemy: e.name },
                target: { type: 'enemy' as const, id: e.id },
                then: [
                  {
                    type: 'ModifySkillTest' as const,
                    onSuccess: [continuation(KYMANI, i.id, 'steal', { enemy: e.id })],
                  },
                  { type: 'MarkTestAbility' as const, key },
                ],
              },
            ]
          : []
      },
      skillModifier: (s, i, t) => {
        const e =
          t.usedAbilities?.includes(key) && t.kind.type === 'evade' && s.enemies[t.kind.enemy]
        // Agent Fletcher reduces their intellect to 0, bonuses included.
        return e && e.code !== FLETCHER ? skillValueFor(s, i.id, 'intellect', t.kind) : 0
      },
      elderSign: (s, i) => ({
        modifier: 1,
        ...(exhaustedHere(s, i.id).length ? { modifier: 0, autoSucceed: true } : {}),
      }),
    })
    registerPlayerCard({
      code,
      effect: (s, _by, step, d) => {
        const e = s.enemies[String(d.enemy)]
        return step === 'steal' &&
          e &&
          s.skillTest &&
          testMargin(s.skillTest) >= enemyMaxHealth(s, e) - e.damageTaken
          ? [{ type: 'DiscardEnemy', enemy: e.id }]
          : []
      },
    })
    return true
  }
  if (code === HOOK) {
    registerPlayerCard({
      code,
      abilities: (s, a, by) =>
        by === a.owner && !a.exhausted && hookUsable(s, by)
          ? [
              {
                key: a.id + ':hook',
                label: 'ability.grapplingHook',
                params: { card: cardName(HOOK) },
                target: { type: 'asset', id: a.id },
                actions: 2,
                provokes: false,
                costs: [exhaust(a)],
                then: [continuation(HOOK, by, 'next', { used: '' })],
              },
            ]
          : [],
      effect: (s, by, _step, d) => {
        const used = String(d.used).split(',').filter(Boolean)
        const rule = (type: string) => ({
          types: [type],
          basic: true,
          quiet: true,
          ...(type === 'investigate' ? { skill: 'agility' as const } : {}),
        })
        const choices = HOOK_ACTIONS.filter(
          (type) => !used.includes(type) && canGrant(s, by, rule(type)),
        ).map((type): Choice => ({
          label: 'choice.extraAction.' + type,
          then: [
            { type: 'TakeImmediateAction', investigator: by, rule: rule(type) },
            continuation(HOOK, by, 'next', { used: [...used, type].join(',') }),
          ],
        }))
        return used.length < 3 && choices.length ? ask(by, [...choices, skip], true) : []
      },
    })
    return true
  }
  if (code === FLETCHER) {
    registerPlayerCard({ code, enemy: AGENT })
    registerEnemy({
      code,
      skillBase: (_s, self, t) =>
        t.investigator === KYMANI &&
        t.kind.type === 'evade' &&
        t.kind.enemy === self.id &&
        t.skill === 'intellect'
          ? 0
          : undefined,
    })
    return true
  }
  return false
}
const AGENT: EnemyCard = {
  kind: 'enemy',
  code: FLETCHER,
  name: cardName(FLETCHER),
  traits: ['Humanoid', 'Coterie', 'Detective'],
  prey: { type: 'only', investigator: KYMANI },
  fight: 2,
  health: 3,
  evade: 3,
  damage: 1,
  horror: 1,
  keywords: ['alert', 'hunter'],
}

export function registerProfileCard(code: string): void {
  if (![registerWilson, registerMarion, registerKohaku, registerKymani].some((f) => f(code)))
    throw new Error('Unreviewed investigator card ' + code)
}
