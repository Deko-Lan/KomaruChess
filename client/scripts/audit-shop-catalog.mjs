import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { grantKomaruItem, purchaseKomaruItem } from '../src/utils/komaruWallet.js'
import { ANNOTATION_COLORS, getSavedAnnotationColor, saveAnnotationColor } from '../src/utils/annotationColors.js'
import { EXCLUSIVE_PIECE_SETS, PIECE_KEYS, getPieceAssetUrl, isPieceSetUnlocked } from '../src/utils/pieceSets.js'
import { SHOP_CATEGORIES, SHOP_ITEMS, SHOP_ITEM_BY_ID, isShopAchievementReady } from '../src/components/shop/catalog.js'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const expectedPrefixes = { pieces: 'piece:', themes: 'theme:', highlights: 'highlight:', frames: 'frame:', titles: 'title:' }
const categoryIds = SHOP_CATEGORIES.map(category => category.id)
assert.equal(new Set(categoryIds).size, categoryIds.length, 'shop categories must have unique IDs')
assert.equal(SHOP_ITEMS.length, SHOP_ITEM_BY_ID.size, 'shop item IDs must be unique')

const pieceItems = SHOP_ITEMS.filter(item => item.category === 'pieces')
assert.equal(EXCLUSIVE_PIECE_SETS.length, 100, 'the existing exclusive piece catalog should contain 100 styles')
assert.equal(pieceItems.length, EXCLUSIVE_PIECE_SETS.length, 'every exclusive piece style needs one shop card')
assert.deepEqual(pieceItems.map(item => item.id), EXCLUSIVE_PIECE_SETS.map(set => `piece:${set.id}`))
assert.ok(pieceItems.every(item => item.achievement), 'each exclusive piece should retain its progress requirement')
assert.ok(SHOP_CATEGORIES.every(category => SHOP_ITEMS.some(item => item.category === category.id)), 'every category should contain items')
const premiumThemeIds = ['theme:neon', 'theme:marble', 'theme:emerald', 'theme:royal']
assert.ok(premiumThemeIds.every(id => SHOP_ITEM_BY_ID.has(id)), 'the four premium board themes should be purchasable')
assert.ok(ANNOTATION_COLORS.filter(option => option.premium).every(option => SHOP_ITEM_BY_ID.get(`highlight:${option.id}`)?.preview.glow), 'each premium highlight should include a glow preview')

for (const item of SHOP_ITEMS) {
  assert.ok(item.id.startsWith(expectedPrefixes[item.category]), `unexpected item ID: ${item.id}`)
  assert.ok(item.nameRu.trim() && item.nameEn.trim(), `missing localized name: ${item.id}`)
  assert.ok(item.descriptionRu.trim() && item.descriptionEn.trim(), `missing localized description: ${item.id}`)
  assert.ok(item.preview, `missing preview data: ${item.id}`)
  assert.ok(item.price === undefined || (Number.isSafeInteger(item.price) && item.price > 0), `invalid price: ${item.id}`)
  assert.ok(Number.isSafeInteger(item.price) || item.achievement, `free items need an explicit achievement: ${item.id}`)
  if (item.achievement) {
    assert.ok(['puzzles', 'lessons', 'botWins1000Plus'].includes(item.achievement.metric), `unknown achievement metric: ${item.id}`)
    assert.ok(Number.isSafeInteger(item.achievement.threshold) && item.achievement.threshold > 0, `invalid achievement threshold: ${item.id}`)
    assert.equal(isShopAchievementReady(item, { puzzles: 0, lessons: 0, botWins1000Plus: 0 }), false)
    assert.equal(isShopAchievementReady(item, { puzzles: 1000, lessons: 1000, botWins1000Plus: 1000 }), true)
  }
}

const uniqueAssetSets = new Set(EXCLUSIVE_PIECE_SETS.map(set => set.assetSet))
const checkedAssets = new Set()
for (const set of uniqueAssetSets) {
  for (const pieceKey of PIECE_KEYS) {
    const assetPath = path.join(projectRoot, 'public', getPieceAssetUrl(set, pieceKey).replace(/^\//, ''))
    assert.ok(fs.existsSync(assetPath), `missing SVG preview asset: ${set}/${pieceKey}`)
    checkedAssets.add(assetPath)
  }
}

const memory = new Map()
globalThis.localStorage = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, String(value)),
}
const paidItem = SHOP_ITEMS.find(item => Number.isSafeInteger(item.price))
const profile = { id: 'shop-catalog-audit', komaruCoins: 1000, shopInventory: [] }
const purchase = purchaseKomaruItem(profile.id, paidItem.id, paidItem.price, profile)
assert.equal(purchase.ok, true, 'the catalog item ID should be accepted by the wallet API')
assert.ok(purchase.wallet.ownedItems.includes(paidItem.id))
assert.equal(purchaseKomaruItem(profile.id, paidItem.id, paidItem.price, profile).reason, 'owned')
const purchasedPiece = pieceItems[0]
const pieceProfile = { id: 'shop-piece-unlock-audit', komaruCoins: 1000, shopInventory: [] }
const piecePurchase = purchaseKomaruItem(pieceProfile.id, purchasedPiece.id, purchasedPiece.price, pieceProfile)
assert.equal(isPieceSetUnlocked(purchasedPiece.id.slice('piece:'.length), pieceProfile), true, 'purchased piece sets should become selectable')
const premiumGlow = ANNOTATION_COLORS.find(option => option.premium)
const glowProfile = { id: 'shop-glow-audit', komaruCoins: 1000, shopInventory: [] }
globalThis.localStorage.setItem('komaru_annotation_color', premiumGlow.id)
assert.equal(getSavedAnnotationColor(glowProfile.id, glowProfile), 'lichess-green', 'unowned premium highlights should remain locked')
const glowPurchase = purchaseKomaruItem(glowProfile.id, `highlight:${premiumGlow.id}`, 200, glowProfile)
const ownedGlowProfile = { ...glowProfile, shopInventory: glowPurchase.wallet.ownedItems }
assert.equal(saveAnnotationColor(premiumGlow.id, ownedGlowProfile), premiumGlow.id, 'purchased glow colors should be selectable')
const insufficient = purchaseKomaruItem('shop-catalog-low-balance', paidItem.id, paidItem.price, { id: 'shop-catalog-low-balance', komaruCoins: 0 })
assert.equal(insufficient.reason, 'insufficient')
const achievementItem = SHOP_ITEMS.find(item => item.achievement && !Number.isSafeInteger(item.price))
const grant = grantKomaruItem('shop-catalog-achievement', achievementItem.id, { id: 'shop-catalog-achievement' })
assert.equal(grant.added, true, 'achievement item IDs should be accepted by the wallet API')
assert.equal(grantKomaruItem('shop-catalog-achievement', achievementItem.id, {}).added, false)

console.log(`Shop catalog audit passed: ${pieceItems.length} exclusive styles, ${SHOP_ITEMS.length} total items, ${checkedAssets.size} unique SVG assets, localized labels, stable IDs, and wallet guards.`)
