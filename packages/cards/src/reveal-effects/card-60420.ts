import { registerPlayerCard } from '@lcg/engine'
// Only playable inside the Mystic reveal effect window.
registerPlayerCard({ code: '60420', canPlay: () => false, inspireReveal: () => true })
