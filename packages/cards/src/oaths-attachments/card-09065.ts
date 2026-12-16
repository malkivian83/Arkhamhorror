import { registerUpgrade } from '../attached-upgrades/register'
// RR: Attach To, Slots. A single Illicit item can use each pocket, never both slots.
registerUpgrade('09065', ['Armor', 'Clothing'], {
  behavior: {
    attachedFlexibleSlots: [{ slots: ['hand', 'accessory'], count: 1, traits: ['Illicit'] }],
  },
})
