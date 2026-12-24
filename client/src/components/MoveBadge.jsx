// One round SVG badge for all ten move ratings (Chess.com style, no square background).
// In HTML use <MoveBadge quality="best" size={20} />; inside another <svg> pass x/y to place it.
export const MOVE_BADGE_META = {
  brilliant: { color: '#1baca6', labelRu: 'Блестящий ход', labelEn: 'Brilliant' },
  great: { color: '#5c8bb0', labelRu: 'Сильный ход', labelEn: 'Great move' },
  best: { color: '#96bc4b', labelRu: 'Лучший ход', labelEn: 'Best' },
  excellent: { color: '#96bc4b', labelRu: 'Отличный ход', labelEn: 'Excellent' },
  good: { color: '#96af8b', labelRu: 'Хороший ход', labelEn: 'Good' },
  book: { color: '#a88865', labelRu: 'Теоретический ход (Книга)', labelEn: 'Book move' },
  inaccuracy: { color: '#f7c631', labelRu: 'Неточность', labelEn: 'Inaccuracy' },
  mistake: { color: '#ffa459', labelRu: 'Ошибка', labelEn: 'Mistake' },
  miss: { color: '#ff7769', labelRu: 'Упущенный шанс', labelEn: 'Miss' },
  blunder: { color: '#fa412d', labelRu: 'Зевок', labelEn: 'Blunder' },
}

const TEXT_GLYPHS = { brilliant: ['!!', 13], great: ['!', 16], inaccuracy: ['?!', 12.5], mistake: ['?', 16], blunder: ['??', 13] }

function Glyph({ quality, color }) {
  const text = TEXT_GLYPHS[quality]
  if (text) return <text x="12" y="16.6" textAnchor="middle" fontSize={text[1]} fontWeight="900" fontFamily="Arial, Helvetica, sans-serif" fill="#fff">{text[0]}</text>
  switch (quality) {
    case 'best': return <path d="M12 5.2l2.1 4.5 4.9.6-3.6 3.4.9 4.9L12 16.2l-4.3 2.4.9-4.9L5 10.3l4.9-.6z" fill="#fff" />
    case 'excellent': return <path d="M5.5 11H8v7.2H5.5zM9.5 18.2V11l3-5.6c1.1 0 1.9.9 1.7 2L13.6 10H18c1 0 1.7.9 1.4 1.8l-1.6 5.6c-.2.5-.6.8-1.2.8z" fill="#fff" />
    case 'good': return <path d="M6.6 12.6l3.6 3.6 7.3-7.6" fill="none" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />
    case 'book': return <g><path d="M12 7.6C10.3 6.5 8 6.3 5.4 6.7v9.7c2.6-.4 4.9-.2 6.6.9 1.7-1.1 4-1.3 6.6-.9V6.7c-2.6-.4-4.9-.2-6.6.9z" fill="#fff" /><path d="M12 7.8v9.3" stroke={color} strokeWidth="1.3" /></g>
    case 'miss': return <path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
    default: return null
  }
}

export default function MoveBadge({ quality, size = 20, x, y, title, className = '', label, ...rest }) {
  const meta = MOVE_BADGE_META[quality]
  if (!meta) return null
  const name = label || title || meta.labelRu
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={name} data-move-badge={quality} className={`shrink-0 ${className}`} overflow="visible" {...rest}>
      <title>{name}</title>
      <circle cx="12" cy="12" r="11" fill={meta.color} stroke="rgba(255,255,255,.9)" strokeWidth="1.2" />
      <Glyph quality={quality} color={meta.color} />
    </svg>
  )
}
