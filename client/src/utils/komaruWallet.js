const STORAGE_VERSION = 1
const MAX_BALANCE = 1_000_000_000
const MAX_REWARD_IDS = 500

const storageKey = (userId) => `komaru_wallet_v${STORAGE_VERSION}:${String(userId || 'guest')}`
const normalizeIds = (value) => Array.isArray(value)
  ? [...new Set(value.filter(item => typeof item === 'string' && item.length > 0 && item.length <= 100))]
  : []

function normalizeWallet(value = {}) {
  const balance = Number(value.balance ?? value.komaruCoins)
  return {
    balance: Number.isSafeInteger(balance) ? Math.max(0, Math.min(MAX_BALANCE, balance)) : 0,
    ownedItems: normalizeIds(value.ownedItems ?? value.shopInventory),
    claimedRewards: normalizeIds(value.claimedRewards).slice(-MAX_REWARD_IDS),
  }
}

function readStoredWallet(userId) {
  if (typeof localStorage === 'undefined') return null
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(userId)) || 'null')
    if (value?.version !== STORAGE_VERSION || !Number.isSafeInteger(value.balance)) return null
    return normalizeWallet(value)
  } catch {
    return null
  }
}

function persistWallet(userId, wallet) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify({ version: STORAGE_VERSION, ...wallet }))
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:wallet-change', { detail: { userId: String(userId || 'guest') } }))
  } catch {}
}

export function getKomaruWallet(userId, profile = {}) {
  return readStoredWallet(userId) || normalizeWallet(profile)
}

export function awardKomaruCoins(userId, amount, rewardId, profile = {}) {
  const wallet = getKomaruWallet(userId, profile)
  const rewardKey = typeof rewardId === 'string' ? rewardId.trim() : ''
  const rewardAmount = Math.floor(Number(amount))
  if (!rewardKey || !Number.isSafeInteger(rewardAmount) || rewardAmount <= 0 || wallet.claimedRewards.includes(rewardKey)) {
    return { wallet, awarded: false }
  }

  const nextWallet = {
    ...wallet,
    balance: Math.min(MAX_BALANCE, wallet.balance + rewardAmount),
    claimedRewards: [...wallet.claimedRewards, rewardKey].slice(-MAX_REWARD_IDS),
  }
  persistWallet(userId, nextWallet)
  return { wallet: nextWallet, awarded: true }
}

export function purchaseKomaruItem(userId, itemId, cost, profile = {}) {
  const wallet = getKomaruWallet(userId, profile)
  const id = typeof itemId === 'string' ? itemId.trim() : ''
  const price = Math.floor(Number(cost))
  if (!id || id.length > 100 || !Number.isSafeInteger(price) || price < 0) return { wallet, ok: false, reason: 'invalid' }
  if (wallet.ownedItems.includes(id)) return { wallet, ok: false, reason: 'owned' }
  if (wallet.balance < price) return { wallet, ok: false, reason: 'insufficient' }

  const nextWallet = {
    ...wallet,
    balance: wallet.balance - price,
    ownedItems: [...wallet.ownedItems, id],
  }
  persistWallet(userId, nextWallet)
  return { wallet: nextWallet, ok: true, reason: null }
}

export function grantKomaruItem(userId, itemId, profile = {}) {
  const wallet = getKomaruWallet(userId, profile)
  const id = typeof itemId === 'string' ? itemId.trim() : ''
  if (!id || id.length > 100 || wallet.ownedItems.includes(id)) return { wallet, added: false }
  const nextWallet = { ...wallet, ownedItems: [...wallet.ownedItems, id] }
  persistWallet(userId, nextWallet)
  return { wallet: nextWallet, added: true }
}
