import {
  customizationCost,
  playerCardDef,
  registerPlayerCard,
  type CardCode,
  type Customizations,
} from '@lcg/engine'

export const IN_THE_THICK_OF_IT = '08125'

registerPlayerCard({ code: IN_THE_THICK_OF_IT, permanent: {} })

/** Printed campaign-creation experience, before buying the initial upgraded cards. */
export const startingExperience = (deck: CardCode[]) =>
  (deck.includes(IN_THE_THICK_OF_IT) ? 3 : 0) + (deck.includes('11095') ? 10 : 0)

export const tabooSurcharge = (code: CardCode, taboo?: '1.2') =>
  taboo === '1.2' && code === '12082' ? 2 : 0

export const startingExperienceSpent = (
  deck: CardCode[],
  sheets: Customizations = {},
  taboo?: '1.2',
) =>
  deck.reduce((spent, code, index) => {
    const card = playerCardDef(code)
    if (
      card?.myriad &&
      deck
        .slice(0, index)
        .some(
          (other) =>
            playerCardDef(other)?.name === card.name && playerCardDef(other)?.xp === card.xp,
        )
    )
      return spent
    // RR Exceptional: twice the printed level.
    const cost = (card?.xp ?? 0) * (card?.exceptional ? 2 : 1) + tabooSurcharge(code, taboo)
    return spent + (card && !card.weakness && !card.story ? cost : 0)
  }, 0) + Object.values(sheets).reduce((sum, sheet) => sum + customizationCost(sheet), 0)
