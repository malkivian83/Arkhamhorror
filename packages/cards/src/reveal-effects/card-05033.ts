import { registerPlayerCard } from '@lcg/engine'
// Only playable inside the Mystic reveal effect window.
registerPlayerCard({
  code: '05033',
  canPlay: () => false,
  inspireReveal: (token) =>
    ['skull', 'cultist', 'tablet', 'elderThing', 'autoFail'].includes(String(token)),
})
