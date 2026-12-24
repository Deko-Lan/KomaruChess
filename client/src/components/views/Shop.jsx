import { useCallback, useEffect, useMemo, useState } from 'react'
import { Award, Check, Coins, Lock, Package, Search, ShoppingBag, Sparkles } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { applyBoardColors, getPieceSetProgress, getPieceAssetUrl, handlePieceImageError, PIECE_KEYS, savePieceSet } from '../../utils/pieceSets.js'
import { saveAnnotationColor } from '../../utils/annotationColors.js'
import { getActiveProfileCosmetic, setActiveProfileCosmetic } from '../../utils/komaruCosmetics.js'
import { getKomaruWallet, grantKomaruItem, purchaseKomaruItem } from '../../utils/komaruWallet.js'
import {
  SHOP_CATEGORIES,
  SHOP_ITEMS,
  SHOP_ITEM_BY_ID,
  getShopItemDescription,
  getShopItemName,
  isShopAchievementReady,
} from '../shop/catalog.js'

const COPY = {
  ru: {
    heading: 'Магазин и коллекция',
    intro: 'Открывайте новые стили и сохраняйте любимые предметы в коллекции.',
    balance: 'Баланс',
    coins: 'монет',
    shopTab: 'Магазин',
    collectionTab: 'Коллекция',
    all: 'Все предметы',
    categories: 'Категории предметов',
    search: 'Найти предмет…',
    shopCount: 'предметов',
    collectionCount: 'в коллекции',
    owned: 'В коллекции',
    claim: 'Забрать бесплатно',
    buy: 'Купить',
    notEnough: 'Не хватает монет',
    locked: 'Условие не выполнено',
    emptyTitle: 'Коллекция пока пуста',
    emptyBody: 'Купите предмет или выполните условие достижения, чтобы добавить его сюда.',
    browseShop: 'Открыть магазин',
    noResults: 'Предметы не найдены.',
    requirement: 'Достижение',
    purchaseSuccess: 'Куплено: {name}',
    claimSuccess: 'Добавлено в коллекцию: {name}',
    alreadyOwned: 'Этот предмет уже есть в коллекции.',
    insufficient: 'Для этой покупки нужно больше монет.',
    purchaseError: 'Покупку не удалось выполнить. Обновите баланс и попробуйте снова.',
    claimUnavailable: 'Достижение пока не выполнено.',
    claimError: 'Не удалось получить предмет. Возможно, он уже добавлен.',
    apply: 'Применить',
    applied: 'Применено',
    applySuccess: 'Применено: {name}',
    applyUnavailable: 'Сначала добавьте предмет в коллекцию.',
    applyError: 'Не удалось применить предмет.',
    unknownItem: 'Предмет из предыдущей версии',
    unknownDescription: 'Сохранённый предмет из вашей коллекции.',
  },
  en: {
    heading: 'Shop and collection',
    intro: 'Unlock new styles and keep your favorite items in one collection.',
    balance: 'Balance',
    coins: 'coins',
    shopTab: 'Shop',
    collectionTab: 'Collection',
    all: 'All items',
    categories: 'Item categories',
    search: 'Search items…',
    shopCount: 'items',
    collectionCount: 'in collection',
    owned: 'In collection',
    claim: 'Claim for free',
    buy: 'Buy',
    notEnough: 'Not enough coins',
    locked: 'Requirement not met',
    emptyTitle: 'Your collection is empty',
    emptyBody: 'Buy an item or complete an achievement to add it here.',
    browseShop: 'Browse the shop',
    noResults: 'No items found.',
    requirement: 'Achievement',
    purchaseSuccess: 'Purchased: {name}',
    claimSuccess: 'Added to collection: {name}',
    alreadyOwned: 'This item is already in your collection.',
    insufficient: 'You need more coins for this purchase.',
    purchaseError: 'Purchase could not be completed. Refresh your balance and try again.',
    claimUnavailable: 'The achievement is not complete yet.',
    claimError: 'The item could not be claimed. It may already be in your collection.',
    apply: 'Apply',
    applied: 'Applied',
    applySuccess: 'Applied: {name}',
    applyUnavailable: 'Add the item to your collection first.',
    applyError: 'The item could not be applied.',
    unknownItem: 'Item from an earlier version',
    unknownDescription: 'A saved item from your collection.',
  },
}

const RU_FORMS = {
  puzzles: ['задачу', 'задачи', 'задач'],
  lessons: ['урок', 'урока', 'уроков'],
}

function russianPlural(count, forms) {
  const lastTwo = Math.abs(count) % 100
  const last = lastTwo % 10
  if (lastTwo >= 11 && lastTwo <= 19) return forms[2]
  if (last === 1) return forms[0]
  if (last >= 2 && last <= 4) return forms[1]
  return forms[2]
}

function getRequirementText(item, progress, language) {
  const { metric, threshold } = item.achievement
  const current = Math.min(Math.max(0, Number(progress[metric]) || 0), threshold)
  if (language === 'ru') {
    if (metric === 'puzzles') return `Решите ${threshold} ${russianPlural(threshold, RU_FORMS.puzzles)} (${current}/${threshold})`
    if (metric === 'lessons') return `Пройдите ${threshold} ${russianPlural(threshold, RU_FORMS.lessons)} (${current}/${threshold})`
    return `Победите ${threshold} ботов с рейтингом 1000+ (${current}/${threshold})`
  }
  if (metric === 'puzzles') return `Solve ${threshold} puzzles (${current}/${threshold})`
  if (metric === 'lessons') return `Complete ${threshold} lessons (${current}/${threshold})`
  return `Beat ${threshold} bots rated 1000+ (${current}/${threshold})`
}

function itemTestId(item) {
  return `shop-item-${item.id.replace(/[^a-zA-Z0-9-]/g, '-')}`
}

function getAppliedShopItemId(item, user) {
  if (typeof localStorage === 'undefined') return ''
  const wallet = getKomaruWallet(user?.id, user)
  if (!wallet.ownedItems.includes(item.id)) return ''
  try {
    if (item.id.startsWith('piece:')) return `piece:${localStorage.getItem('komaru_piece_set') || ''}`
    if (item.id.startsWith('theme:')) return `theme:${localStorage.getItem('komaru_board_scheme') || ''}`
    if (item.id.startsWith('highlight:')) return `highlight:${localStorage.getItem('komaru_annotation_color') || ''}`
    if (item.id.startsWith('frame:')) return getActiveProfileCosmetic('frame', user?.id, user)
    if (item.id.startsWith('title:')) return getActiveProfileCosmetic('title', user?.id, user)
  } catch {}
  return ''
}

function ItemPreview({ item, user, language }) {
  if (item.type === 'piece') {
    const pieceSetId = item.id.slice('piece:'.length)
    return (
      <div className="grid h-20 grid-cols-6 gap-1 rounded-lg border border-komaru-border bg-komaru-bg p-2" aria-hidden="true">
        {PIECE_KEYS.slice(0, 6).map(pieceKey => (
          <img
            key={pieceKey}
            src={getPieceAssetUrl(pieceSetId, pieceKey)}
            alt=""
            loading="lazy"
            decoding="async"
            onError={(event) => handlePieceImageError(event, pieceKey)}
            className="h-full w-full object-contain"
            style={item.preview.filter === 'none' ? undefined : { filter: item.preview.filter }}
          />
        ))}
      </div>
    )
  }

  if (item.type === 'theme') {
    return (
      <div className="grid h-20 grid-cols-4 grid-rows-4 overflow-hidden rounded-lg border border-komaru-border" aria-hidden="true">
        {Array.from({ length: 16 }, (_, index) => {
          const isLight = (Math.floor(index / 4) + index % 4) % 2 === 0
          return <span key={index} style={{ backgroundColor: isLight ? item.preview.light : item.preview.dark }} />
        })}
      </div>
    )
  }

  if (item.type === 'highlight') {
    return (
      <div className="flex h-20 items-center justify-center rounded-lg border border-komaru-border bg-komaru-bg" aria-hidden="true">
        <span className="relative flex h-12 w-12 items-center justify-center rounded-md" style={{ backgroundColor: item.preview.color, boxShadow: item.preview.glow ? `0 0 18px ${item.preview.color}` : undefined }}>
          <span className="absolute inset-1 rounded-sm border-2" style={{ borderColor: item.preview.ring, boxShadow: `0 0 0 2px ${item.preview.color}` }} />
          <Sparkles className="relative h-5 w-5" style={{ color: '#FFFFFF' }} />
        </span>
      </div>
    )
  }

  if (item.type === 'frame') {
    return (
      <div className="flex h-20 items-center justify-center rounded-lg border border-komaru-border bg-komaru-bg" aria-hidden="true">
        <span
          className="flex h-14 w-14 items-center justify-center rounded-full border-4 bg-komaru-card text-lg font-bold text-komaru-text"
          style={{ borderColor: item.preview.color, boxShadow: `0 0 0 2px ${item.preview.ring}` }}
        >
          {user?.avatar
            ? <img src={user.avatar} alt="" className="h-full w-full rounded-full object-cover" />
            : (user?.username?.[0]?.toUpperCase() || 'K')}
        </span>
      </div>
    )
  }

  return (
    <div className="flex h-20 items-center justify-center rounded-lg border border-komaru-border bg-komaru-bg" aria-hidden="true">
      <span className="inline-flex items-center gap-2 rounded-full border border-komaru-border bg-komaru-card px-3 py-2 text-sm font-semibold text-komaru-text">
        <span className="text-xl leading-none" style={{ color: item.preview?.color }}>{item.preview?.glyph || '★'}</span>
        <span>{getShopItemName(item, language)}</span>
      </span>
    </div>
  )
}

function ShopItemCard({ item, user, language, copy, wallet, progress, pendingId, isCollection, onPurchase, onClaim, onApply }) {
  const isOwned = wallet.ownedItems.includes(item.id)
  const isApplied = isCollection && getAppliedShopItemId(item, user) === item.id
  const achievementReady = isShopAchievementReady(item, progress)
  const canClaim = !!item.achievement && achievementReady
  const canPurchase = Number.isSafeInteger(item.price) && item.price >= 0 && wallet.balance >= item.price
  const isPending = pendingId === item.id
  const disabled = isOwned || isPending || (!canClaim && (!Number.isSafeInteger(item.price) || !canPurchase))
  const actionText = isOwned
    ? copy.owned
    : isPending
      ? copy.buy
      : canClaim
        ? copy.claim
        : Number.isSafeInteger(item.price)
          ? canPurchase ? `${copy.buy} · ${item.price}` : `${copy.notEnough} · ${item.price}`
          : copy.locked
  const action = canClaim ? onClaim : onPurchase

  return (
    <article
      data-testid={itemTestId(item)}
      data-item-id={item.id}
      className="flex min-w-0 flex-col rounded-xl border border-komaru-border bg-komaru-card p-3 shadow-sm transition-colors hover:border-komaru-accent/50 sm:p-4"
    >
      <ItemPreview item={item} user={user} language={language} />
      <div className="mt-3 flex min-h-[4.5rem] items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-komaru-text" title={getShopItemName(item, language)}>{getShopItemName(item, language)}</h3>
          <p className="mt-1 text-xs leading-5 text-komaru-textMuted">{getShopItemDescription(item, language)}</p>
        </div>
        {item.achievement && <Award className="mt-0.5 h-4 w-4 shrink-0 text-komaru-accent" aria-label={copy.requirement} />}
      </div>
      {item.achievement && (
        <div className="mt-3 flex min-h-10 items-center gap-2 rounded-lg border border-komaru-border bg-komaru-bg px-3 py-2 text-xs text-komaru-textMuted">
          <Award className="h-4 w-4 shrink-0 text-komaru-accent" aria-hidden="true" />
          <span>{getRequirementText(item, progress, language)}</span>
        </div>
      )}
      <div className="mt-auto pt-3">
        <button
          type="button"
          data-testid={`shop-action-${item.id.replace(/[^a-zA-Z0-9-]/g, '-')}`}
          onClick={() => action(item)}
          disabled={disabled}
          className={`flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-komaru-accent ${disabled ? 'cursor-not-allowed border border-komaru-border bg-komaru-bg text-komaru-textMuted opacity-80' : 'bg-komaru-accent text-[var(--komaru-btn-primary-text)] hover:bg-komaru-accent-hover'}`}
          aria-label={`${actionText}: ${getShopItemName(item, language)}`}
        >
          {isOwned
            ? <Check className="h-4 w-4" aria-hidden="true" />
            : canClaim
              ? <Award className="h-4 w-4" aria-hidden="true" />
              : canPurchase
                ? <Coins className="h-4 w-4" aria-hidden="true" />
                : <Lock className="h-4 w-4" aria-hidden="true" />}
          <span>{actionText}</span>
        </button>
        {isCollection && item.type !== 'legacy' && (
          <button
            type="button"
            data-testid={`shop-apply-${item.id.replace(/[^a-zA-Z0-9-]/g, '-')}`}
            data-applied={isApplied}
            onClick={() => onApply(item)}
            disabled={!isOwned || isApplied}
            className={`mt-2 flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-komaru-accent ${isApplied ? 'border-komaru-accent/50 bg-komaru-accent/10 text-komaru-accent' : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/50 hover:text-komaru-accent disabled:cursor-not-allowed disabled:opacity-50'}`}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{isApplied ? copy.applied : copy.apply}</span>
          </button>
        )}
      </div>
    </article>
  )
}

function ShopView({ user: userProp }) {
  const auth = useAuth()
  const user = userProp || auth.user
  const language = String(auth.language || 'ru').toLowerCase().startsWith('ru') ? 'ru' : 'en'
  const copy = COPY[language]
  const [wallet, setWallet] = useState(() => getKomaruWallet(user?.id, user))
  const [progress, setProgress] = useState(() => getPieceSetProgress(user))
  const [tab, setTab] = useState('shop')
  const [category, setCategory] = useState(() => {
    try {
      const requested = sessionStorage.getItem('komaru_shop_category')
      sessionStorage.removeItem('komaru_shop_category')
      return SHOP_CATEGORIES.some(item => item.id === requested) ? requested : 'pieces'
    } catch {
      return 'pieces'
    }
  })
  const [search, setSearch] = useState('')
  const [pendingId, setPendingId] = useState('')
  const [notice, setNotice] = useState('')

  const refreshWallet = useCallback(() => {
    setWallet(getKomaruWallet(user?.id, user))
    setProgress(getPieceSetProgress(user))
  }, [user])

  useEffect(() => {
    refreshWallet()
    const handleStorage = () => refreshWallet()
    const handleProgress = () => setProgress(getPieceSetProgress(user))
    window.addEventListener('storage', handleStorage)
    window.addEventListener('komaru:wallet-change', handleStorage)
    window.addEventListener('komaru:piece-progress-change', handleProgress)
    return () => {
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('komaru:wallet-change', handleStorage)
      window.removeEventListener('komaru:piece-progress-change', handleProgress)
    }
  }, [refreshWallet, user])

  const collectionItems = useMemo(() => {
    const owned = new Set(wallet.ownedItems)
    const knownItems = SHOP_ITEMS.filter(item => owned.has(item.id))
    const unknownItems = wallet.ownedItems
      .filter(id => !SHOP_ITEM_BY_ID.has(id))
      .map(id => ({
        id,
        category: 'legacy',
        type: 'legacy',
        nameRu: copy.unknownItem,
        nameEn: copy.unknownItem,
        descriptionRu: copy.unknownDescription,
        descriptionEn: copy.unknownDescription,
        preview: { glyph: '★', color: 'var(--komaru-accent)' },
      }))
    return [...knownItems, ...unknownItems]
  }, [wallet.ownedItems, copy])

  const visibleItems = useMemo(() => {
    const source = tab === 'collection'
      ? collectionItems.filter(item => category === 'all' || item.category === category)
      : SHOP_ITEMS.filter(item => category === 'all' || item.category === category)
    const query = search.trim().toLowerCase()
    return query
      ? source.filter(item => `${item.nameRu} ${item.nameEn} ${item.descriptionRu} ${item.descriptionEn} ${item.id}`.toLowerCase().includes(query))
      : source
  }, [category, collectionItems, search, tab])

  const categoryCounts = useMemo(() => {
    const source = tab === 'collection' ? collectionItems : SHOP_ITEMS
    return {
      all: source.length,
      ...Object.fromEntries(SHOP_CATEGORIES.map(item => [item.id, source.filter(product => product.category === item.id).length])),
    }
  }, [collectionItems, tab])

  const syncWallet = useCallback((nextWallet) => {
    setWallet(nextWallet)
    auth.updateUser({ komaruCoins: nextWallet.balance, shopInventory: nextWallet.ownedItems })
  }, [auth])

  const handlePurchase = useCallback((item) => {
    if (pendingId) return
    setPendingId(item.id)
    const currentWallet = getKomaruWallet(user?.id, user)
    if (currentWallet.ownedItems.includes(item.id)) {
      setWallet(currentWallet)
      setNotice(copy.alreadyOwned)
      setPendingId('')
      return
    }
    const result = purchaseKomaruItem(user?.id, item.id, item.price, user)
    setWallet(result.wallet)
    if (!result.ok) {
      setNotice(result.reason === 'insufficient' ? copy.insufficient : result.reason === 'owned' ? copy.alreadyOwned : copy.purchaseError)
      setPendingId('')
      return
    }
    syncWallet(result.wallet)
    setNotice(copy.purchaseSuccess.replace('{name}', getShopItemName(item, language)))
    setPendingId('')
  }, [copy, language, pendingId, syncWallet, user])

  const handleClaim = useCallback((item) => {
    if (pendingId) return
    setPendingId(item.id)
    const latestProgress = getPieceSetProgress(user)
    setProgress(latestProgress)
    if (!isShopAchievementReady(item, latestProgress)) {
      setNotice(copy.claimUnavailable)
      setPendingId('')
      return
    }
    const result = grantKomaruItem(user?.id, item.id, user)
    if (!result.added) {
      setWallet(result.wallet)
      setNotice(copy.claimError)
      setPendingId('')
      return
    }
    syncWallet(result.wallet)
    setNotice(copy.claimSuccess.replace('{name}', getShopItemName(item, language)))
    setPendingId('')
  }, [copy, language, pendingId, syncWallet, user])

  const handleApplyItem = useCallback((item) => {
    const currentWallet = getKomaruWallet(user?.id, user)
    if (!currentWallet.ownedItems.includes(item.id)) {
      setNotice(copy.applyUnavailable)
      return
    }
    let applied = false
    if (item.id.startsWith('piece:')) {
      const setId = item.id.slice('piece:'.length)
      applied = savePieceSet(setId, user)
      if (applied) document.documentElement.style.setProperty('--komaru-piece-set', setId)
    } else if (item.id.startsWith('theme:')) {
      applyBoardColors(item.preview, item.id.slice('theme:'.length))
      applied = true
    } else if (item.id.startsWith('highlight:')) {
      const colorId = item.id.slice('highlight:'.length)
      applied = saveAnnotationColor(colorId, user) === colorId
    } else if (item.id.startsWith('frame:')) {
      applied = setActiveProfileCosmetic('frame', item.id, user?.id, user)
    } else if (item.id.startsWith('title:')) {
      applied = setActiveProfileCosmetic('title', item.id, user?.id, user)
    }
    setNotice(applied ? copy.applySuccess.replace('{name}', getShopItemName(item, language)) : copy.applyError)
  }, [copy, language, user])

  const categories = useMemo(() => [
    { id: 'all', label: copy.all },
    ...SHOP_CATEGORIES.map(item => ({ id: item.id, label: language === 'ru' ? item.labelRu : item.labelEn })),
  ], [copy.all, language])

  return (
    <section data-testid="shop-root" className="mx-auto w-full max-w-7xl px-4 py-6 text-komaru-text sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-komaru-text sm:text-3xl">{copy.heading}</h1>
          <p className="mt-2 max-w-2xl text-sm text-komaru-textMuted">{copy.intro}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3 rounded-xl border border-komaru-border bg-komaru-card px-4 py-3" data-testid="shop-balance">
          <Coins className="h-5 w-5 text-komaru-accent" aria-hidden="true" />
          <div>
            <span className="block text-xs text-komaru-textMuted">{copy.balance}</span>
            <strong className="font-mono text-lg tabular-nums text-komaru-text">{new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US').format(wallet.balance)}</strong>
            <span className="ml-1 text-xs text-komaru-textMuted">{copy.coins}</span>
          </div>
        </div>
      </header>

      <nav className="mt-6 flex gap-2 border-b border-komaru-border" role="tablist" aria-label={copy.heading}>
        <button
          type="button"
          role="tab"
          id="shop-tab-shop"
          data-testid="shop-tab-shop"
          aria-selected={tab === 'shop'}
          aria-controls="shop-panel"
          onClick={() => { setTab('shop'); setCategory('pieces'); setNotice('') }}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-komaru-accent ${tab === 'shop' ? 'border-komaru-accent text-komaru-accent' : 'border-transparent text-komaru-textMuted hover:text-komaru-text'}`}
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />{copy.shopTab}
          <span className="rounded-full bg-komaru-bg px-2 py-0.5 text-xs tabular-nums">{SHOP_ITEMS.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          id="shop-tab-collection"
          data-testid="shop-tab-collection"
          aria-selected={tab === 'collection'}
          aria-controls="collection-panel"
          onClick={() => { setTab('collection'); setCategory('all'); setNotice('') }}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-komaru-accent ${tab === 'collection' ? 'border-komaru-accent text-komaru-accent' : 'border-transparent text-komaru-textMuted hover:text-komaru-text'}`}
        >
          <Package className="h-4 w-4" aria-hidden="true" />{copy.collectionTab}
          <span className="rounded-full bg-komaru-bg px-2 py-0.5 text-xs tabular-nums">{wallet.ownedItems.length}</span>
        </button>
      </nav>

      <div
        id={tab === 'shop' ? 'shop-panel' : 'collection-panel'}
        role="tabpanel"
        aria-labelledby={tab === 'shop' ? 'shop-tab-shop' : 'shop-tab-collection'}
        className="pt-5"
      >
        {notice && <p role="status" aria-live="polite" className="mb-4 rounded-lg border border-komaru-accent/40 bg-komaru-accent/10 px-4 py-3 text-sm text-komaru-text">{notice}</p>}

        <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-komaru-textMuted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder={copy.search}
              aria-label={copy.search}
              data-testid="shop-search"
              className="w-full rounded-lg border border-komaru-border bg-komaru-card py-2.5 pl-10 pr-3 text-sm text-komaru-text placeholder:text-komaru-textMuted focus:border-komaru-accent focus:outline-none focus:ring-2 focus:ring-komaru-accent/20"
            />
          </label>
          <p className="text-xs text-komaru-textMuted sm:text-right">
            {tab === 'collection' ? `${wallet.ownedItems.length} ${copy.collectionCount}` : `${SHOP_ITEMS.length} ${copy.shopCount}`}
          </p>
        </div>

        <div className="mb-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label={copy.categories}>
          {categories.map(item => (
            <button
              key={item.id}
              type="button"
              data-testid={`shop-category-${item.id}`}
              aria-pressed={category === item.id}
              onClick={() => setCategory(item.id)}
              className={`shrink-0 rounded-full border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-komaru-accent sm:text-sm ${category === item.id ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-accent' : 'border-komaru-border bg-komaru-card text-komaru-textMuted hover:border-komaru-accent/50 hover:text-komaru-text'}`}
            >
              {item.label}<span className="ml-2 font-mono tabular-nums">{categoryCounts[item.id] || 0}</span>
            </button>
          ))}
        </div>

        {tab === 'shop' && (category === 'pieces' || category === 'all') && !search && (
          <div data-testid="free-cats-card" className="mb-4 flex flex-col gap-3 rounded-2xl border border-komaru-accent/40 bg-komaru-accent/5 p-4 sm:flex-row sm:items-center">
            <div className="grid h-16 w-full grid-cols-6 gap-1 rounded-lg border border-komaru-border bg-komaru-bg p-1.5 sm:w-72" aria-hidden="true">
              {PIECE_KEYS.slice(0, 6).map(pieceKey => <img key={pieceKey} src={getPieceAssetUrl('komaru-cats', pieceKey)} alt="" className="h-full w-full object-contain" />)}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold text-komaru-text">{language === 'ru' ? 'Коты Komaru' : 'Komaru Cats'} <span className="ml-1 rounded-full bg-komaru-accent/15 px-2 py-0.5 text-xs text-komaru-accent">{language === 'ru' ? 'бесплатно' : 'free'}</span></h2>
              <p className="text-sm text-komaru-textMuted">{language === 'ru' ? 'Фирменный набор из 12 котов-фигур. Доступен всем без покупки.' : 'The signature set of 12 cat pieces. Free for everyone.'}</p>
            </div>
            <button type="button" data-testid="free-cats-apply" className="btn-primary" onClick={() => { savePieceSet('komaru-cats', user); setNotice(language === 'ru' ? 'Набор «Коты Komaru» выбран.' : 'Komaru Cats selected.') }}>{language === 'ru' ? 'Выбрать' : 'Use'}</button>
          </div>
        )}

        {tab === 'collection' && wallet.ownedItems.length === 0 && category === 'all' && !search ? (
          <div className="rounded-2xl border border-dashed border-komaru-border bg-komaru-card/60 px-6 py-12 text-center">
            <Package className="mx-auto h-9 w-9 text-komaru-textMuted" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold text-komaru-text">{copy.emptyTitle}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-komaru-textMuted">{copy.emptyBody}</p>
            <button type="button" onClick={() => { setTab('shop'); setCategory('pieces') }} className="btn-primary mt-5 inline-flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />{copy.browseShop}
            </button>
          </div>
        ) : visibleItems.length === 0 ? (
          <p className="rounded-xl border border-komaru-border bg-komaru-card px-5 py-8 text-center text-sm text-komaru-textMuted">{copy.noResults}</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="shop-items">
            {visibleItems.map(item => (
              <ShopItemCard
                key={item.id}
                item={item}
                user={user}
                language={language}
                copy={copy}
                wallet={wallet}
                progress={progress}
                pendingId={pendingId}
                isCollection={tab === 'collection'}
                onPurchase={handlePurchase}
                onClaim={handleClaim}
                onApply={handleApplyItem}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export default ShopView
