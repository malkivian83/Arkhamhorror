// RR: Customizable, Attach To, Slots, Search, Resign, Experience. The Raven Quill.
import {
  assetTraits,
  cardSheet,
  discardLocked,
  getInvestigator,
  playerCardDef,
  recordedChoices,
  refinableOptions,
  registerPlayerCard,
  type Asset,
  type Choice,
  type GameState,
  type InvestigatorId,
  type Message,
} from '@lcg/engine'
import { afterEntry, entered, playable, playFrom, unique } from '../borrowed-plays/common'
import { ask, cardName, continuation } from '../dunwich-pilot/effects'
import { arcaneUses, has, list, owns, skip, usesOf } from './common'

const QUILL = '09042'
const named = (s: GameState, by: InvestigatorId, code: string) =>
  playerCardDef(code)?.type === 'asset' &&
  recordedChoices(QUILL, cardSheet(s, by, QUILL)).includes(cardName(code))
const attach = (by: InvestigatorId, a: Asset): Message => ({
  type: 'AttachEventToAsset',
  asset: a.id,
  investigator: by,
  code: QUILL,
  trait: assetTraits(a).find((t) => t === 'Tome' || t === 'Spell') ?? assetTraits(a)[0] ?? '',
})
const hosts = (s: GameState, by: InvestigatorId) =>
  Object.values(s.assets).filter((a) => a.owner === by && named(s, by, a.code))

registerPlayerCard({
  code: QUILL,
  canPlay: (s, by) =>
    s.activeTurn === by && (hosts(s, by).length > 0 || owns(s, by, QUILL, 'supernaturalRecord')),
  play: (s, by) =>
    ask(by, [
      ...hosts(s, by).map((a): Choice => ({
        label: 'choice.attachUpgrade',
        params: { card: cardName(a.code) },
        target: { type: 'asset', id: a.id },
        then: [attach(by, a)],
      })),
      ...(owns(s, by, QUILL, 'supernaturalRecord')
        ? [
            {
              label: 'choice.quillSearch',
              then: [
                {
                  type: 'BeginDeckSearch' as const,
                  investigator: by,
                  then: {
                    type: 'PlayerCardEffect' as const,
                    code: QUILL,
                    investigator: by,
                    step: 'found',
                  },
                },
              ],
            },
          ]
        : []),
    ]),
  attachedSlotless: (u) => has(u, 'spectralBinding'),
  attachedQuiet: (u) => has(u, 'livingQuill'),
  attachedResolvingSkills: (u) => (has(u, 'mysticVane') ? 2 : 0),
  attachedFastOptions: (s, host, index) => {
    const u = host.upgrades![index]!
    // The tokens moved must be of the type the attached asset can spend.
    return !has(u, 'energySap') || u.exhausted || !arcaneUses(host.code)
      ? []
      : Object.values(s.assets)
          .filter(
            (a) =>
              a.owner === u.owner &&
              a.id !== host.id &&
              a.uses > 0 &&
              usesOf(a.code) === usesOf(host.code),
          )
          .map((a) => ({
            key: `upgrade:${host.id}:${index}:${QUILL}:${a.id}`,
            investigator: u.owner,
            label: 'ability.quillSap',
            params: { card: cardName(a.code), host: cardName(host.code) },
            target: { type: 'asset' as const, id: a.id },
            then: [
              { type: 'ExhaustUpgrade' as const, asset: host.id, index },
              { type: 'TransferUses' as const, from: a.id, to: host.id, amount: 1 },
            ],
          }))
  },
  afterHostAction: (host, n) =>
    has(host.upgrades![n]!, 'interwovenInk')
      ? [continuation(QUILL, host.upgrades![n]!.owner, 'weave', { asset: host.id })]
      : [],
  attachedGameEnd: (s, host, n, reason) => {
    const by = host.upgrades![n]!.owner
    return reason === 'gameEnds' || getInvestigator(s, by).resigned
      ? [continuation(QUILL, by, 'end', { host: host.code })]
      : []
  },
  effect: (s, by, step, d) => {
    if (step === 'found') {
      const i = getInvestigator(s, by)
      const zones = [
        ['hand', i.hand],
        ['discard', discardLocked(s, by) ? [] : i.discard],
        ['deck', list(d.cards)],
      ] as const
      return [
        ...ask(
          by,
          [
            ...zones.flatMap(([zone, cards]) =>
              unique(cards.filter((c) => named(s, by, c) && playable(s, by, c))).map(
                (code): Choice => ({
                  label: 'choice.quillPlay_' + zone,
                  params: { card: cardName(code) },
                  then: [playFrom(by, code, by, zone), afterEntry(s, QUILL, by, 'bind', code)],
                }),
              ),
            ),
            skip,
          ],
          true,
        ),
        { type: 'ShuffleDeck', investigator: by },
      ]
    }
    if (step === 'bind') {
      const host = entered(s, by, d)
      return host ? [attach(by, host)] : []
    }
    if (step === 'weave') {
      const host = s.assets[String(d.asset)]
      const index = host?.upgrades?.findIndex(
        (u) => u.code === QUILL && u.owner === by && !u.exhausted,
      )
      if (!host || index === undefined || index < 0) return []
      const tired = Object.values(s.assets).filter(
        (a) => a.owner === by && a.id !== host.id && a.exhausted,
      )
      return tired.length
        ? ask(
            by,
            [
              ...tired.map((a): Choice => ({
                label: 'choice.readyAsset',
                params: { card: cardName(a.code) },
                target: { type: 'asset', id: a.id },
                then: [
                  { type: 'ExhaustUpgrade', asset: host.id, index },
                  { type: 'ReadyAsset', asset: a.id },
                ],
              })),
              skip,
            ],
            true,
          )
        : []
    }
    if (step !== 'end') return []
    const waiting = String(s.campaignLog?.values['ravenQuill:' + by] ?? '')
    return ask(
      by,
      [
        ...refinableOptions(by, QUILL, cardSheet(s, by, QUILL) ?? {}).map((option): Choice => ({
          label: 'customization.' + option,
          then: [{ type: 'RefineCard', investigator: by, code: QUILL, option, additional: true }],
        })),
        {
          label: 'choice.quillDiscount',
          params: { card: cardName(String(d.host)) },
          then: [
            {
              type: 'RecordNote',
              note: 'ravenQuill:' + by,
              value: [waiting, String(d.host)].filter(Boolean).join(','),
              hidden: true,
            },
          ],
        },
        skip,
      ],
      true,
    )
  },
})
