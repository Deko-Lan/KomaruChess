import { getKomaruWallet } from './komaruWallet.js'

const STORAGE_VERSION = 1
const profileCosmeticKey = (type, userId) => `komaru_profile_${type}_v${STORAGE_VERSION}:${String(userId || 'guest')}`
const TYPE_PREFIX = Object.freeze({ frame: 'frame:', title: 'title:' })

export function getActiveProfileCosmetic(type, userId, profile = {}) {
  const prefix = TYPE_PREFIX[type]
  if (!prefix || typeof localStorage === 'undefined') return ''
  try {
    const itemId = localStorage.getItem(profileCosmeticKey(type, userId || profile?.id)) || ''
    if (!itemId.startsWith(prefix)) return ''
    const wallet = getKomaruWallet(userId || profile?.id || 'guest', profile)
    return wallet.ownedItems.includes(itemId) ? itemId : ''
  } catch {
    return ''
  }
}

export function setActiveProfileCosmetic(type, itemId, userId, profile = {}) {
  const prefix = TYPE_PREFIX[type]
  if (!prefix || typeof itemId !== 'string' || !itemId.startsWith(prefix) || typeof localStorage === 'undefined') return false
  const resolvedUserId = userId || profile?.id || 'guest'
  const wallet = getKomaruWallet(resolvedUserId, profile)
  if (!wallet.ownedItems.includes(itemId)) return false
  try {
    localStorage.setItem(profileCosmeticKey(type, resolvedUserId), itemId)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('komaru:profile-cosmetics-change', { detail: { userId: resolvedUserId, type, itemId } }))
    }
    return true
  } catch {
    return false
  }
}
