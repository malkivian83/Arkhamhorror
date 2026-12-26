import { playerCardBehavior, registerPlayerCard } from '@lcg/engine'
/** Events that mention parley without being a parley themselves. */
const MENTIONS = ['09081', '10010', '10078', '60173']
registerPlayerCard({
  code: '10128',
  playsDiscardEvents: (code) => !!playerCardBehavior(code)?.parley || MENTIONS.includes(code),
})
