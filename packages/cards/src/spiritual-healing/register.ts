// RR Permanent. The purchase effect is resolved once in campaign.purchase.
import { registerPlayerCard } from '@lcg/engine'
export function registerSpiritualHealing(code: string) {
  if (code !== '11098') throw Error(code)
  registerPlayerCard({ code, permanent: {} })
}
