import { setAsideCards, type AbilityOption, type Asset, type GameState } from '@lcg/engine'
import { cardName, option } from '../advanced-tests/common'
export const EYES = '10035'
export const BLADE = '10036'
/** Both cards of the pair trade places; only the Blade receives the charges. */
export const swap = (s: GameState, a: Asset) =>
  setAsideCards(s, a.originalOwner ?? a.owner, a.code === EYES ? BLADE : EYES).length
    ? [
        {
          ...option(
            a,
            [
              {
                type: 'SwapSetAsideAsset' as const,
                asset: a.id,
                code: a.code === EYES ? BLADE : EYES,
                moveUses: a.code === EYES,
              },
            ],
            ':swap',
          ),
          label: 'ability.valusiaSwap',
          params: { card: cardName(a.code), other: cardName(a.code === EYES ? BLADE : EYES) },
        },
      ]
    : []
export const fastSwap = (s: GameState, a: Asset): AbilityOption[] =>
  swap(s, a).map((o) => ({ ...o, actions: 0, provokes: false }))
