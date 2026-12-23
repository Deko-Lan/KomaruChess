import { ANNOTATION_COLORS } from '../../utils/annotationColors.js'
import { EXCLUSIVE_PIECE_SETS } from '../../utils/pieceSets.js'

export const SHOP_CATEGORIES = Object.freeze([
  { id: 'pieces', labelRu: 'Стили фигур', labelEn: 'Piece styles' },
  { id: 'themes', labelRu: 'Темы доски', labelEn: 'Board themes' },
  { id: 'highlights', labelRu: 'Подсветка', labelEn: 'Highlights' },
  { id: 'frames', labelRu: 'Рамки профиля', labelEn: 'Profile frames' },
  { id: 'titles', labelRu: 'Титулы и значки', labelEn: 'Titles & badges' },
])

const pieceItems = EXCLUSIVE_PIECE_SETS.map((pieceSet, index) => ({
  id: `piece:${pieceSet.id}`,
  category: 'pieces',
  type: 'piece',
  nameRu: pieceSet.label,
  nameEn: pieceSet.labelEn || pieceSet.label,
  descriptionRu: 'Эксклюзивный стиль фигур для шахматной доски.',
  descriptionEn: 'An exclusive piece style for your chessboard.',
  price: pieceSet.isVariant ? 180 : 140,
  achievement: pieceSet.unlock ? {
    metric: pieceSet.unlock.metric,
    threshold: pieceSet.unlock.threshold,
    source: 'piece',
  } : null,
  preview: {
    assetSet: pieceSet.assetSet,
    filter: pieceSet.filter,
    accent: pieceSet.accent || ['#38BDF8', '#FBBF24', '#A5F3FC', '#CBD5E1'][index % 4],
  },
}))

const themeItems = [
  {
    id: 'theme:green-black', category: 'themes', type: 'theme',
    nameRu: 'Зелёно-кремовая', nameEn: 'Green & cream',
    descriptionRu: 'Классическая зелёная доска со светлыми клетками.', descriptionEn: 'Classic green squares with a warm cream contrast.',
    price: 220, preview: { light: '#EEEED2', dark: '#779552' },
  },
  {
    id: 'theme:brown-blue', category: 'themes', type: 'theme',
    nameRu: 'Коричневая классика', nameEn: 'Classic brown',
    descriptionRu: 'Тёплые деревянные оттенки для спокойной партии.', descriptionEn: 'Warm wood tones for a calm game.',
    price: 220, preview: { light: '#F0D9B5', dark: '#B58863' },
  },
  {
    id: 'theme:purple-orange', category: 'themes', type: 'theme',
    nameRu: 'Лавандовая', nameEn: 'Lavender',
    descriptionRu: 'Лавандовые клетки с насыщенным фиолетовым контрастом.', descriptionEn: 'Lavender squares with a rich violet contrast.',
    price: 240, preview: { light: '#E6C9F5', dark: '#A267B8' },
  },
  {
    id: 'theme:gray-red', category: 'themes', type: 'theme',
    nameRu: 'Серо-сиреневая', nameEn: 'Gray & lilac',
    descriptionRu: 'Сдержанная серая палитра с сиреневыми клетками.', descriptionEn: 'A restrained gray palette with lilac squares.',
    price: 240, preview: { light: '#F2F2F2', dark: '#9999FF' },
  },
  {
    id: 'theme:neon', category: 'themes', type: 'theme',
    nameRu: 'Неоновая', nameEn: 'Neon',
    descriptionRu: 'Холодные светлые клетки и яркий сине-голубой контраст.', descriptionEn: 'Cool bright squares with a vivid blue-cyan contrast.',
    price: 420, preview: { light: '#E9F8FF', dark: '#1D6B91' },
  },
  {
    id: 'theme:marble', category: 'themes', type: 'theme',
    nameRu: 'Мрамор', nameEn: 'Marble',
    descriptionRu: 'Сдержанные каменные оттенки с мягким контрастом.', descriptionEn: 'Softly contrasted stone shades inspired by marble.',
    price: 420, preview: { light: '#F5F1EA', dark: '#77756E' },
  },
  {
    id: 'theme:emerald', category: 'themes', type: 'theme',
    nameRu: 'Изумрудная', nameEn: 'Emerald',
    descriptionRu: 'Светлый нефрит и глубокий изумрудный тон.', descriptionEn: 'Pale jade paired with a deep emerald tone.',
    price: 460, preview: { light: '#D6F0E0', dark: '#0F6B4F' },
  },
  {
    id: 'theme:royal', category: 'themes', type: 'theme',
    nameRu: 'Королевская', nameEn: 'Royal',
    descriptionRu: 'Лавандовый свет и насыщенный королевский фиолетовый.', descriptionEn: 'Lavender light squares with a rich royal violet.',
    price: 460, preview: { light: '#E8DBFF', dark: '#59369B' },
  },
]

const highlightItems = ANNOTATION_COLORS.map((color, index) => ({
  id: `highlight:${color.id}`,
  category: 'highlights',
  type: 'highlight',
  nameRu: color.label,
  nameEn: color.labelEn,
  descriptionRu: 'Цвет стрелок и отметок на доске.',
  descriptionEn: 'A color for arrows and markings on the board.',
  price: color.premium ? 190 + index * 10 : 90 + index * 10,
  preview: { color: color.color, ring: '#FFFFFF', glow: !!color.premium },
}))

const frameItems = [
  {
    id: 'frame:aurora', category: 'frames', type: 'frame',
    nameRu: 'Аврора', nameEn: 'Aurora',
    descriptionRu: 'Холодное сияние вокруг аватара.', descriptionEn: 'A cool glow around your avatar.',
    price: 280, preview: { color: '#22D3EE', ring: '#0E7490' },
  },
  {
    id: 'frame:ember', category: 'frames', type: 'frame',
    nameRu: 'Угольный жар', nameEn: 'Ember',
    descriptionRu: 'Огненная рамка для решительных партий.', descriptionEn: 'A fiery frame for decisive games.',
    price: 300, preview: { color: '#FB7185', ring: '#C2410C' },
  },
  {
    id: 'frame:amethyst', category: 'frames', type: 'frame',
    nameRu: 'Аметист', nameEn: 'Amethyst',
    descriptionRu: 'Фиолетовый акцент для профиля.', descriptionEn: 'A violet accent for your profile.',
    price: 320, preview: { color: '#A78BFA', ring: '#6D28D9' },
  },
  {
    id: 'frame:laurel', category: 'frames', type: 'frame',
    nameRu: 'Лавровый венок', nameEn: 'Laurel',
    descriptionRu: 'Рамка за решение 20 шахматных задач.', descriptionEn: 'A frame earned by solving 20 chess puzzles.',
    achievement: { metric: 'puzzles', threshold: 20 },
    preview: { color: '#34D399', ring: '#047857' },
  },
  {
    id: 'frame:mentor', category: 'frames', type: 'frame',
    nameRu: 'Наставник', nameEn: 'Mentor',
    descriptionRu: 'Рамка за прохождение 12 уроков.', descriptionEn: 'A frame earned by completing 12 lessons.',
    achievement: { metric: 'lessons', threshold: 12 },
    preview: { color: '#FBBF24', ring: '#B45309' },
  },
]

const titleItems = [
  {
    id: 'title:strategist', category: 'titles', type: 'title',
    nameRu: 'Стратег', nameEn: 'Strategist',
    descriptionRu: 'Титул для вдумчивых игроков.', descriptionEn: 'A title for thoughtful players.',
    price: 160, preview: { glyph: '♟', color: '#38BDF8' },
  },
  {
    id: 'title:endgame-artist', category: 'titles', type: 'title',
    nameRu: 'Мастер эндшпиля', nameEn: 'Endgame artist',
    descriptionRu: 'Титул для точной игры в окончаниях.', descriptionEn: 'A title for precise endgame play.',
    price: 190, preview: { glyph: '♜', color: '#A78BFA' },
  },
  {
    id: 'title:club-regular', category: 'titles', type: 'title',
    nameRu: 'Завсегдатай клуба', nameEn: 'Club regular',
    descriptionRu: 'Значок для тех, кто регулярно играет.', descriptionEn: 'A badge for players who keep coming back.',
    price: 150, preview: { glyph: '★', color: '#FBBF24' },
  },
  {
    id: 'title:puzzle-scholar', category: 'titles', type: 'badge',
    nameRu: 'Знаток задач', nameEn: 'Puzzle scholar',
    descriptionRu: 'Значок за решение 30 шахматных задач.', descriptionEn: 'A badge earned by solving 30 chess puzzles.',
    achievement: { metric: 'puzzles', threshold: 30 },
    preview: { glyph: '✦', color: '#34D399' },
  },
  {
    id: 'title:opening-scholar', category: 'titles', type: 'badge',
    nameRu: 'Знаток дебютов', nameEn: 'Opening scholar',
    descriptionRu: 'Значок за прохождение 8 уроков.', descriptionEn: 'A badge earned by completing 8 lessons.',
    achievement: { metric: 'lessons', threshold: 8 },
    preview: { glyph: '⌂', color: '#F472B6' },
  },
  {
    id: 'title:bot-hunter', category: 'titles', type: 'title',
    nameRu: 'Охотник на ботов', nameEn: 'Bot hunter',
    descriptionRu: 'Титул за 5 побед над ботами с рейтингом 1000+.', descriptionEn: 'A title earned with 5 wins against bots rated 1000+.',
    achievement: { metric: 'botWins1000Plus', threshold: 5 },
    preview: { glyph: '⚔', color: '#FB7185' },
  },
  {
    id: 'title:tactician', category: 'titles', type: 'title',
    nameRu: 'Тактик', nameEn: 'Tactician',
    descriptionRu: 'Титул за 10 побед над ботами с рейтингом 1000+.', descriptionEn: 'A title earned with 10 wins against bots rated 1000+.',
    achievement: { metric: 'botWins1000Plus', threshold: 10 },
    preview: { glyph: '⚡', color: '#F97316' },
  },
]

export const SHOP_ITEMS = Object.freeze([
  ...pieceItems,
  ...themeItems,
  ...highlightItems,
  ...frameItems,
  ...titleItems,
].map(item => Object.freeze(item)))

export const SHOP_ITEM_BY_ID = new Map(SHOP_ITEMS.map(item => [item.id, item]))

export function getShopItemName(item, language = 'ru') {
  return language === 'ru' ? item.nameRu : item.nameEn
}

export function getShopItemDescription(item, language = 'ru') {
  return language === 'ru' ? item.descriptionRu : item.descriptionEn
}

export function isShopAchievementReady(item, progress = {}) {
  return !!item?.achievement && Number(progress[item.achievement.metric] || 0) >= item.achievement.threshold
}
