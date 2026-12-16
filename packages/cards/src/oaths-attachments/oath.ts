import { playerCardDef, registerPlayerCard, type GameState, type ReactionOption } from '@lcg/engine'
const titles = ['11121', '11122', '11123']
const full = (s: GameState) =>
  Object.values(s.assets).filter((a) => titles.includes(a.code)).length >= 3
export function registerOath(code: string, traits: string[]) {
  registerPlayerCard({
    code,
    sharedSlot: { key: 'sacred-oath', size: 3 },
    deckLimitBySubtitle: true,
    requiredInvestigatorTraits: ['Cultist', 'Cursed', 'Silver Twilight'],
    canPlay: (s) => !full(s),
    cannotEnterPlay: full,
    reactions: (s, t, self): ReactionOption[] => {
      if (t.type !== 'whenTreacheryDrawn' || t.investigator !== self.owner) return []
      const c = s.treacheries[t.treachery]
      if (
        !c ||
        c.owner ||
        c.canceled ||
        playerCardDef(c.code)?.weakness ||
        !c.traits?.some((x) => traits.includes(x))
      )
        return []
      return Object.values(s.assets)
        .filter((a) => a.owner === self.owner && titles.includes(a.code))
        .map((a) => ({
          key: self.id + ':oath:' + a.id,
          investigator: self.owner,
          label: 'choice.discard',
          params: { card: playerCardDef(a.code)!.subname! },
          target: { type: 'asset', id: a.id },
          then: [
            { type: 'DiscardAsset', asset: a.id, asCost: true },
            { type: 'CancelRevelation', treachery: c.id },
          ],
        }))
    },
  })
}
