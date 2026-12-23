// RR: Uses, Search, Play, Exile, Max once per campaign, Skill Tests.
import {
  getInvestigator,
  playerCardDef,
  type Asset,
  type Choice,
  type GameState,
  type Message,
  type SkillType,
} from '@lcg/engine'
import { ask, continuation, registerAdvancedCard } from '../advanced-tests/common'
import { card, playable, playFrom, skip, unique } from '../borrowed-plays/common'

const COFFER = '05196'
const OPENED = 'councilsCofferOpened'
const SKILLS: SkillType[] = ['willpower', 'intellect', 'combat', 'agility']
const opened = (s: GameState) => !!s.campaignLog?.notes.includes(OPENED)
const free = (s: GameState, by: string, codes: string[]) =>
  unique(codes).filter((code) => {
    const def = playerCardDef(code)
    return (
      (def?.type === 'asset' || def?.type === 'event') && playable(s, by, code, { noCost: true })
    )
  })

registerAdvancedCard({
  code: COFFER,
  sharedAbilities: true,
  initialUses: (s) => s.startingInvestigatorCount ?? s.investigators.length,
  abilities: (_s, a: Asset, by) =>
    a.uses > 0
      ? SKILLS.map((skill) => ({
          key: `${a.id}:${skill}`,
          label: `ability.openCoffer_${skill}`,
          params: { n: 5 },
          actions: 2,
          provokes: true,
          then: [
            {
              type: 'BeginSkillTest' as const,
              investigator: by,
              source: a.id,
              skill,
              difficulty: 5,
              kind: {
                type: 'effect' as const,
                source: playerCardDef(COFFER)!.name,
                onSuccess: [
                  {
                    type: 'AfterCurrentSkillTest' as const,
                    then: [
                      { type: 'RemoveUses' as const, asset: a.id, amount: 1 },
                      continuation(COFFER, a.owner, 'locks', { asset: a.id }),
                    ],
                  },
                ],
                onFail: [],
                onFailEach: [],
              },
            },
          ],
        }))
      : [],
  effect: (s, by, step, d) => {
    if (step === 'locks') {
      const a = s.assets[String(d.asset)]
      if (!a || a.uses > 0 || opened(s)) return []
      return [
        { type: 'RecordNote', note: OPENED },
        ...s.investigators
          .filter((i) => !i.eliminated)
          .map((i): Message => continuation(COFFER, i.id, 'choose')),
        { type: 'ExileCard', investigator: a.owner, code: COFFER, asset: a.id },
      ]
    }
    const me = getInvestigator(s, by)
    if (step === 'choose') {
      const discarded = free(s, by, me.discard)
      return ask(
        by,
        [
          ...(me.deck.length
            ? [
                {
                  label: 'ability.searchDeck',
                  then: [
                    {
                      type: 'BeginDeckSearch' as const,
                      investigator: by,
                      then: {
                        type: 'PlayerCardEffect' as const,
                        code: COFFER,
                        investigator: by,
                        step: 'found',
                      },
                    },
                  ],
                },
              ]
            : []),
          ...discarded.map((code) =>
            card('choice.playFromDiscardFree', code, [
              playFrom(by, code, by, 'discard', [], { noCost: true }),
            ]),
          ),
          skip,
        ] as Choice[],
        true,
      )
    }
    if (step !== 'found') return []
    const shuffle: Message = { type: 'ShuffleDeck', investigator: by }
    return ask(
      by,
      [
        ...free(s, by, JSON.parse(String(d.cards)) as string[]).map((code) =>
          card('choice.playFree', code, [
            playFrom(by, code, by, 'deck', [], { noCost: true }),
            shuffle,
          ]),
        ),
        { label: 'choice.skip', then: [shuffle] },
      ],
      true,
    )
  },
})
