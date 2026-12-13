// RR Bonded and Max. The two plays are shared by the group.
import { registerPlayerCard, setAsideCards } from '@lcg/engine'
const code = '06028',
  top = 10,
  max = 2
registerPlayerCard({
  code: '06027',
  canPlay: (s, by) =>
    !s.noEncounterDeck &&
    s.encounterDeck.length >= top &&
    (s.bondedEncounterPlays?.[code] ?? 0) < max &&
    setAsideCards(s, by, code, true).length > 0,
  play: (_s, investigator) => [{ type: 'ShuffleBondedEncounter', investigator, code, top, max }],
})
