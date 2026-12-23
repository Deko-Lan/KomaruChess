import assert from 'node:assert/strict'
import { awardKomaruCoins, getKomaruWallet, grantKomaruItem, purchaseKomaruItem } from '../src/utils/komaruWallet.js'

const storage = new Map()
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
}

const profile = { komaruCoins: 200, shopInventory: [] }
const firstAward = awardKomaruCoins('wallet-audit-user', 50, 'puzzle:one', profile)
assert.equal(firstAward.awarded, true)
assert.equal(firstAward.wallet.balance, 250)
const duplicateAward = awardKomaruCoins('wallet-audit-user', 50, 'puzzle:one', profile)
assert.equal(duplicateAward.awarded, false)
assert.equal(duplicateAward.wallet.balance, 250)
const purchase = purchaseKomaruItem('wallet-audit-user', 'board:neon', 125, profile)
assert.equal(purchase.ok, true)
assert.equal(purchase.wallet.balance, 125)
assert.deepEqual(purchase.wallet.ownedItems, ['board:neon'])
const rejectedPurchase = purchaseKomaruItem('wallet-audit-user', 'frame:gold', 200, profile)
assert.equal(rejectedPurchase.reason, 'insufficient')
assert.equal(rejectedPurchase.wallet.balance, 125)
const achievement = grantKomaruItem('wallet-audit-user', 'title:tactician', profile)
assert.equal(achievement.added, true)
assert.equal(getKomaruWallet('wallet-audit-user', profile).balance, 125)
assert.deepEqual(getKomaruWallet('wallet-audit-user', profile).ownedItems, ['board:neon', 'title:tactician'])
assert.equal(getKomaruWallet('wallet-audit-other', { komaruCoins: 12 }).balance, 12)
console.log('PASS wallet rewards, idempotency, purchases, achievement grants, and per-user persistence')
