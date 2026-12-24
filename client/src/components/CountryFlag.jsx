import { memo } from 'react'

// Vector country flags (inline SVG, 3:2 viewBox 30x20). No emoji, no network requests.
const W = 30
const H = 20

const starPoints = (cx, cy, radius, rotation = -90) => {
  const inner = radius * 0.382
  return Array.from({ length: 10 }, (_, index) => {
    const angle = ((rotation + index * 36) * Math.PI) / 180
    const r = index % 2 === 0 ? radius : inner
    return `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`
  }).join(' ')
}

const Star = ({ cx, cy, r, fill = '#fff', rotation }) => <polygon points={starPoints(cx, cy, r, rotation)} fill={fill} />

const radial = (cx, cy, r1, r2, count, stroke, width = 0.35) => (
  Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2
    return <line key={index} x1={cx + r1 * Math.cos(angle)} y1={cy + r1 * Math.sin(angle)} x2={cx + r2 * Math.cos(angle)} y2={cy + r2 * Math.sin(angle)} stroke={stroke} strokeWidth={width} />
  })
)

const hBands = (colors, weights) => {
  const total = (weights || colors.map(() => 1)).reduce((sum, value) => sum + value, 0)
  let offset = 0
  return colors.map((color, index) => {
    const height = (H * (weights ? weights[index] : 1)) / total
    const rect = <rect key={index} x="0" y={offset} width={W} height={height + 0.02} fill={color} />
    offset += height
    return rect
  })
}

const vBands = (colors, weights) => {
  const total = (weights || colors.map(() => 1)).reduce((sum, value) => sum + value, 0)
  let offset = 0
  return colors.map((color, index) => {
    const width = (W * (weights ? weights[index] : 1)) / total
    const rect = <rect key={index} x={offset} y="0" width={width + 0.02} height={H} fill={color} />
    offset += width
    return rect
  })
}

const nordic = (background, cross, edge) => (
  <>
    <rect width={W} height={H} fill={background} />
    {edge && <path d="M0 10H30M11 0V20" stroke={edge} strokeWidth="6" />}
    <path d="M0 10H30M11 0V20" stroke={cross} strokeWidth={edge ? 3 : 4} />
  </>
)

const crescent = (cx, cy, r, color, bg, shift = 0.8) => (
  <>
    <circle cx={cx} cy={cy} r={r} fill={color} />
    <circle cx={cx + r * shift} cy={cy} r={r * 0.82} fill={bg} />
  </>
)

const unionJack = (x = 0, y = 0, w = W, h = H) => (
  <svg x={x} y={y} width={w} height={h} viewBox="0 0 30 20" preserveAspectRatio="none">
    <rect width="30" height="20" fill="#012169" />
    <path d="M0 0L30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
    <path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" strokeWidth="1.6" />
    <path d="M15 0V20M0 10H30" stroke="#fff" strokeWidth="6.4" />
    <path d="M15 0V20M0 10H30" stroke="#C8102E" strokeWidth="3.6" />
  </svg>
)

const shield = (x, y, w, h, fill, stroke = '#fff') => (
  <path d={`M${x} ${y}h${w}v${h * 0.55}q0 ${h * 0.45} ${-w / 2} ${h * 0.45}q${-w / 2} 0 ${-w / 2} ${-h * 0.45}z`} fill={fill} stroke={stroke} strokeWidth="0.4" />
)

const FLAGS = {
  RU: () => hBands(['#FFFFFF', '#0039A6', '#D52B1E']),
  UA: () => hBands(['#005BBB', '#FFD500']),
  BY: () => (
    <>
      {hBands(['#CF101A', '#007C30'], [2, 1])}
      <rect width="3.6" height={H} fill="#fff" />
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M1.8 ${1.2 + i * 3.2}l1.2 1.2l-1.2 1.2l-1.2 -1.2z`} fill="#CF101A" />)}
    </>
  ),
  DE: () => hBands(['#000000', '#DD0000', '#FFCE00']),
  NL: () => hBands(['#AE1C28', '#FFFFFF', '#21468B']),
  AT: () => hBands(['#ED2939', '#FFFFFF', '#ED2939']),
  BG: () => hBands(['#FFFFFF', '#00966E', '#D62612']),
  HU: () => hBands(['#CD2A3E', '#FFFFFF', '#436F4D']),
  LT: () => hBands(['#FDB913', '#006A44', '#C1272D']),
  EE: () => hBands(['#0072CE', '#000000', '#FFFFFF']),
  LV: () => hBands(['#9E3039', '#FFFFFF', '#9E3039'], [2, 1, 2]),
  PL: () => hBands(['#FFFFFF', '#DC143C']),
  ID: () => hBands(['#E70011', '#FFFFFF']),
  AM: () => hBands(['#D90012', '#0033A0', '#F2A800']),
  LU: () => hBands(['#ED2939', '#FFFFFF', '#00A1DE']),
  TH: () => hBands(['#A51931', '#F4F5F8', '#2D2A4A', '#F4F5F8', '#A51931'], [1, 1, 2, 1, 1]),
  FR: () => vBands(['#0055A4', '#FFFFFF', '#EF4135']),
  IT: () => vBands(['#009246', '#FFFFFF', '#CE2B37']),
  IE: () => vBands(['#169B62', '#FFFFFF', '#FF883E']),
  RO: () => vBands(['#002B7F', '#FCD116', '#CE1126']),
  BE: () => vBands(['#000000', '#FAE042', '#ED2939']),
  MX: () => (
    <>
      {vBands(['#006847', '#FFFFFF', '#CE1126'])}
      <circle cx="15" cy="10" r="2.6" fill="#8C5A2B" opacity="0.85" />
    </>
  ),
  CA: () => (
    <>
      {vBands(['#D52B1E', '#FFFFFF', '#D52B1E'], [1, 2, 1])}
      <path d="M15 4.2l1.2 2.4 1.7-.6-.5 3.4 1.9-1.3.6 1.4 1.3-.2-.9 2.9 1.2.8-3.6 2.6.1 1.2-3 .1v2.4h-.6v-2.4l-3-.1.1-1.2-3.6-2.6 1.2-.8-.9-2.9 1.3.2.6-1.4 1.9 1.3-.5-3.4 1.7.6z" fill="#D52B1E" />
    </>
  ),
  AZ: () => (
    <>
      {hBands(['#00B5E2', '#EF3340', '#509E2F'])}
      {crescent(13.4, 10, 3, '#fff', '#EF3340')}
      <Star cx={17.6} cy={10} r={1.3} />
    </>
  ),
  GE: () => (
    <>
      <rect width={W} height={H} fill="#fff" />
      <path d="M15 0V20M0 10H30" stroke="#FF0000" strokeWidth="3.2" />
      {[[7.5, 5], [22.5, 5], [7.5, 15], [22.5, 15]].map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y - 1.8}V${y + 1.8}M${x - 1.8} ${y}H${x + 1.8}`} stroke="#FF0000" strokeWidth="1.1" />)}
    </>
  ),
  NO: () => nordic('#BA0C2F', '#00205B', '#fff'),
  SE: () => nordic('#006AA7', '#FECC02'),
  DK: () => nordic('#C8102E', '#fff'),
  FI: () => nordic('#fff', '#003580'),
  CH: () => (
    <>
      <rect width={W} height={H} fill="#DA291C" />
      <path d="M15 4.5V15.5M9.5 10H20.5" stroke="#fff" strokeWidth="3.6" />
    </>
  ),
  PT: () => (
    <>
      {vBands(['#006600', '#FF0000'], [2, 3])}
      <circle cx="12" cy="10" r="3.4" fill="#FFE000" />
      <circle cx="12" cy="10" r="2" fill="#fff" stroke="#D00" strokeWidth="0.8" />
    </>
  ),
  ES: () => (
    <>
      {hBands(['#AA151B', '#F1BF00', '#AA151B'], [1, 2, 1])}
      <rect x="7" y="7" width="3.2" height="5" rx="0.8" fill="#AD1519" stroke="#8A5A19" strokeWidth="0.5" />
    </>
  ),
  GB: () => unionJack(),
  US: () => (
    <>
      <rect width={W} height={H} fill="#fff" />
      {Array.from({ length: 7 }, (_, i) => <rect key={i} y={(i * 2 * H) / 13} width={W} height={H / 13} fill="#B22234" />)}
      <rect width="12.6" height={(7 * H) / 13} fill="#3C3B6E" />
      {Array.from({ length: 4 }, (_, row) => Array.from({ length: 5 }, (_, col) => (row % 2 === 1 && col === 4 ? null : <circle key={`${row}-${col}`} cx={1.5 + col * 2.4 + (row % 2) * 1.2} cy={1.5 + row * 2.2} r="0.55" fill="#fff" />)))}
    </>
  ),
  AU: () => (
    <>
      <rect width={W} height={H} fill="#012169" />
      {unionJack(0, 0, 15, 10)}
      <Star cx={7.5} cy={15} r={2.4} />
      <Star cx={22} cy={14} r={1.4} />
      <Star cx={25.5} cy={8} r={1.2} />
      <Star cx={22} cy={3.5} r={1.4} />
      <Star cx={19} cy={8.5} r={1.1} />
    </>
  ),
  CN: () => (
    <>
      <rect width={W} height={H} fill="#DE2910" />
      <Star cx={5} cy={5} r={3} fill="#FFDE00" />
      <Star cx={10} cy={2} r={1} fill="#FFDE00" rotation={-70} />
      <Star cx={12} cy={4.2} r={1} fill="#FFDE00" rotation={-40} />
      <Star cx={12} cy={7.2} r={1} fill="#FFDE00" rotation={-10} />
      <Star cx={10} cy={9.4} r={1} fill="#FFDE00" rotation={20} />
    </>
  ),
  JP: () => (
    <>
      <rect width={W} height={H} fill="#fff" />
      <circle cx="15" cy="10" r="6" fill="#BC002D" />
    </>
  ),
  KR: () => (
    <>
      <rect width={W} height={H} fill="#fff" />
      <circle cx="15" cy="10" r="5" fill="#CD2E3A" />
      <path d="M10 10a5 5 0 0 0 10 0a2.5 2.5 0 0 0 -5 0a2.5 2.5 0 0 1 -5 0z" fill="#0047A0" />
      {[[5, 4.5, 45], [25, 4.5, -45], [5, 15.5, -45], [25, 15.5, 45]].map(([x, y, angle]) => (
        <g key={`${x}-${y}`} transform={`rotate(${angle} ${x} ${y})`} stroke="#000" strokeWidth="0.7">
          <path d={`M${x - 2.2} ${y - 1}H${x + 2.2}M${x - 2.2} ${y}H${x + 2.2}M${x - 2.2} ${y + 1}H${x + 2.2}`} />
        </g>
      ))}
    </>
  ),
  IN: () => (
    <>
      {hBands(['#FF9933', '#FFFFFF', '#138808'])}
      <circle cx="15" cy="10" r="2.5" fill="none" stroke="#000080" strokeWidth="0.45" />
      {radial(15, 10, 0.5, 2.4, 24, '#000080', 0.22)}
    </>
  ),
  UZ: () => (
    <>
      {hBands(['#0099B5', '#CE1126', '#FFFFFF', '#CE1126', '#1EB53A'], [8, 0.6, 7.4, 0.6, 8])}
      {crescent(4.6, 3.6, 2.4, '#fff', '#0099B5')}
      {[[8.2, 1.6], [10.2, 3.1], [8.2, 4.6], [10.6, 5.6], [12.6, 3.1], [12.6, 1.4]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="0.5" fill="#fff" />)}
    </>
  ),
  KZ: () => (
    <>
      <rect width={W} height={H} fill="#00AFCA" />
      <circle cx="16" cy="8" r="3.2" fill="#FEC50C" />
      {radial(16, 8, 3.8, 5.2, 24, '#FEC50C', 0.5)}
      <path d="M10.5 14.2q5.5 3.2 11 0q-5.5 1.4 -11 0z" fill="#FEC50C" />
      <path d="M2.5 2v16" stroke="#FEC50C" strokeWidth="1.2" strokeDasharray="1.4 1" />
    </>
  ),
  KG: () => (
    <>
      <rect width={W} height={H} fill="#E8112D" />
      <circle cx="15" cy="10" r="4.7" fill="#FFEF00" />
      {radial(15, 10, 4.6, 6.2, 40, '#FFEF00', 0.5)}
      <circle cx="15" cy="10" r="3.2" fill="#E8112D" />
      <path d="M12.2 10h5.6M13 8.4q2 1.2 4 0M13 11.6q2 -1.2 4 0" stroke="#FFEF00" strokeWidth="0.45" fill="none" />
    </>
  ),
  TR: () => (
    <>
      <rect width={W} height={H} fill="#E30A17" />
      <circle cx="11" cy="10" r="5" fill="#fff" />
      <circle cx="12.4" cy="10" r="4" fill="#E30A17" />
      <Star cx={16.6} cy={10} r={2.1} rotation={0} />
    </>
  ),
  VN: () => (
    <>
      <rect width={W} height={H} fill="#DA251D" />
      <Star cx={15} cy={10.4} r={6} fill="#FFFF00" />
    </>
  ),
  IL: () => (
    <>
      <rect width={W} height={H} fill="#fff" />
      <rect y="2.2" width={W} height="2.6" fill="#0038B8" />
      <rect y="15.2" width={W} height="2.6" fill="#0038B8" />
      <path d="M15 6.2l3.2 5.5h-6.4zM15 13.8l-3.2 -5.5h6.4z" fill="none" stroke="#0038B8" strokeWidth="0.8" />
    </>
  ),
  SA: () => (
    <>
      <rect width={W} height={H} fill="#006C35" />
      <path d="M7 7.5q8 -2.6 16 0M8.5 10q6.5 -1.6 13 0" stroke="#fff" strokeWidth="0.9" fill="none" strokeLinecap="round" />
      <path d="M8 14.2H22" stroke="#fff" strokeWidth="0.9" />
      <path d="M8 14.2l-1.4 0.6M22 14.2h1.2" stroke="#fff" strokeWidth="0.9" />
    </>
  ),
  BR: () => (
    <>
      <rect width={W} height={H} fill="#009C3B" />
      <path d="M15 2.2L27.4 10L15 17.8L2.6 10z" fill="#FFDF00" />
      <circle cx="15" cy="10" r="4.1" fill="#002776" />
      <path d="M11 9.1q4.2 -1 8.1 1.6" stroke="#fff" strokeWidth="0.8" fill="none" />
    </>
  ),
  CZ: () => (
    <>
      {hBands(['#FFFFFF', '#D7141A'])}
      <path d="M0 0L15 10L0 20z" fill="#11457E" />
    </>
  ),
  SK: () => (
    <>
      {hBands(['#FFFFFF', '#0B4EA2', '#EE1C25'])}
      {shield(6, 4, 8, 12, '#EE1C25')}
      <path d="M10 6.5V13M7.8 8.2H12.2M8.3 10.2H11.7" stroke="#fff" strokeWidth="0.9" />
    </>
  ),
  HR: () => (
    <>
      {hBands(['#FF0000', '#FFFFFF', '#0093DD'])}
      {shield(12, 6.2, 6, 7.6, '#fff', '#C00')}
      {[0, 1, 2].map(row => [0, 1, 2].map(col => (row + col) % 2 === 0 ? <rect key={`${row}-${col}`} x={12.5 + col * 1.67} y={6.8 + row * 1.5} width="1.67" height="1.5" fill="#FF0000" /> : null))}
    </>
  ),
  RS: () => (
    <>
      {hBands(['#C6363C', '#0C4076', '#FFFFFF'])}
      {shield(6, 4, 6, 9, '#C6363C', '#fff')}
    </>
  ),
  SI: () => (
    <>
      {hBands(['#FFFFFF', '#005DA4', '#ED1C24'])}
      {shield(5, 3, 6, 8, '#005DA4', '#fff')}
      <path d="M6.2 8.4l1.4 -1.6l1.4 1.6l1.4 -1.6" stroke="#fff" strokeWidth="0.5" fill="none" />
    </>
  ),
  GR: () => (
    <>
      {Array.from({ length: 9 }, (_, i) => <rect key={i} y={(i * H) / 9} width={W} height={H / 9 + 0.02} fill={i % 2 === 0 ? '#0D5EAF' : '#FFFFFF'} />)}
      <rect width={(5 * H) / 9} height={(5 * H) / 9} fill="#0D5EAF" />
      <path d={`M${(5 * H) / 18} 0V${(5 * H) / 9}M0 ${(5 * H) / 18}H${(5 * H) / 9}`} stroke="#fff" strokeWidth="2.2" />
    </>
  ),
  MY: () => (
    <>
      {Array.from({ length: 14 }, (_, i) => <rect key={i} y={(i * H) / 14} width={W} height={H / 14 + 0.02} fill={i % 2 === 0 ? '#CC0001' : '#FFFFFF'} />)}
      <rect width="15" height={(8 * H) / 14} fill="#010066" />
      {crescent(6, 5.7, 3.4, '#FFCC00', '#010066')}
      <Star cx={10.6} cy={5.7} r={2.2} fill="#FFCC00" />
    </>
  ),
  PH: () => (
    <>
      {hBands(['#0038A8', '#CE1126'])}
      <path d="M0 0L15 10L0 20z" fill="#fff" />
      <circle cx="4.4" cy="10" r="1.8" fill="#FCD116" />
      <Star cx={1.5} cy={3.4} r={1.1} fill="#FCD116" />
      <Star cx={1.5} cy={16.6} r={1.1} fill="#FCD116" />
      <Star cx={8.6} cy={10} r={1.1} fill="#FCD116" />
    </>
  ),
  // --- flags added for every interface language (countries, then regional flags) ---
  IR: () => (
    <>
      {hBands(['#239F40', '#FFFFFF', '#DA0000'])}
      <circle cx="15" cy="10" r="2.2" fill="none" stroke="#DA0000" strokeWidth="0.9" />
    </>
  ),
  PK: () => (
    <>
      <rect width={W} height={H} fill="#01411C" />
      <rect width="7.5" height={H} fill="#FFFFFF" />
      {crescent(19, 10, 5, '#FFFFFF', '#01411C', 0.28)}
      <Star cx={22.6} cy={6.6} r={1.8} />
    </>
  ),
  BD: () => (
    <>
      <rect width={W} height={H} fill="#006A4E" />
      <circle cx="13.5" cy="10" r="5.6" fill="#F42A41" />
    </>
  ),
  LK: () => (
    <>
      <rect width={W} height={H} fill="#FFBE29" />
      <rect x="1" y="1" width="28" height="18" fill="#8D153A" />
      <rect x="1" y="1" width="3.2" height="18" fill="#00534E" />
      <rect x="4.2" y="1" width="3.2" height="18" fill="#EB7400" />
      <path d="M12 6.5q4-3 8 0 2 3.5 0 7-4 2.5-8 0-2-3.5 0-7z" fill="#FFBE29" />
    </>
  ),
  NP: () => (
    <>
      <rect width={W} height={H} fill="#FFFFFF" opacity="0" />
      <path d="M5 0.8L24.5 9.6H12.2L24.5 19.2H5Z" fill="#DC143C" stroke="#003893" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="9.2" cy="7.4" r="1.5" fill="#fff" />
      <circle cx="9.2" cy="14.6" r="1.7" fill="#fff" />
    </>
  ),
  MM: () => (
    <>
      {hBands(['#FECB00', '#34B232', '#EA2839'])}
      <Star cx={15} cy={10.6} r={6.6} />
    </>
  ),
  KH: () => (
    <>
      {hBands(['#032EA1', '#E00025', '#032EA1'], [1, 2, 1])}
      <path d="M9.5 13.2h11v-1.4h-1.3V9.8h-1.2V8h-1V6h-1.2V4.8h-.9V6h-1.2V8h-1v1.8h-1.2v2H10.8z" fill="#FFFFFF" />
    </>
  ),
  LA: () => (
    <>
      {hBands(['#CE1126', '#002868', '#CE1126'], [1, 2, 1])}
      <circle cx="15" cy="10" r="3.9" fill="#FFFFFF" />
    </>
  ),
  ET: () => (
    <>
      {hBands(['#078930', '#FCDD09', '#DA121A'])}
      <circle cx="15" cy="10" r="4.8" fill="#0F47AF" />
      <Star cx={15} cy={10.2} r={3.4} fill="#FCDD09" />
    </>
  ),
  KE: () => (
    <>
      {hBands(['#000000', '#FFFFFF', '#BB0000', '#FFFFFF', '#006600'], [6, 1, 6, 1, 6])}
      <ellipse cx="15" cy="10" rx="2.8" ry="5.6" fill="#BB0000" stroke="#000" strokeWidth="0.7" />
      <path d="M15 4.6V15.4M12.8 10h4.4" stroke="#fff" strokeWidth="0.7" />
    </>
  ),
  NG: () => vBands(['#008751', '#FFFFFF', '#008751']),
  ZA: () => (
    <>
      <rect width={W} height="10" fill="#DE3831" />
      <rect y="10" width={W} height="10" fill="#002395" />
      <path d="M0 1L10.5 10L0 19M10.5 10H30" fill="none" stroke="#FFFFFF" strokeWidth="5.2" />
      <path d="M0 1L10.5 10L0 19M10.5 10H30" fill="none" stroke="#007A4D" strokeWidth="3.2" />
      <path d="M0 3.8L6.4 10L0 16.2Z" fill="#000" stroke="#FFB612" strokeWidth="1" />
    </>
  ),
  AL: () => (
    <>
      <rect width={W} height={H} fill="#E41E20" />
      <path d="M15 5.4l-2.2 1.6-2.6-1.2.8 2.4-1.8 2 2.4.6.4 2.8 3 -.8 3 .8.4-2.8 2.4-.6-1.8-2 .8-2.4-2.6 1.2z" fill="#000" />
    </>
  ),
  MK: () => (
    <>
      <rect width={W} height={H} fill="#D20000" />
      {radial(15, 10, 3, 22, 8, '#FFE600', 1.7)}
      <circle cx="15" cy="10" r="3.2" fill="#FFE600" stroke="#D20000" strokeWidth="0.8" />
    </>
  ),
  MT: () => (
    <>
      {vBands(['#FFFFFF', '#CF142B'])}
      <path d="M3 2.2h3.2v1.2h1.2v3.2H6.2v1.2H3V6.6H1.8V3.4H3z" fill="#9AA0A6" stroke="#6B7280" strokeWidth="0.3" />
    </>
  ),
  IS: () => (
    <>
      <rect width={W} height={H} fill="#02529C" />
      <path d="M0 10H30M10 0V20" stroke="#FFFFFF" strokeWidth="5" />
      <path d="M0 10H30M10 0V20" stroke="#DC1E35" strokeWidth="2.4" />
    </>
  ),
  FO: () => (
    <>
      <rect width={W} height={H} fill="#FFFFFF" />
      <path d="M0 10H30M10 0V20" stroke="#005EB8" strokeWidth="5.4" />
      <path d="M0 10H30M10 0V20" stroke="#EF303E" strokeWidth="2.6" />
    </>
  ),
  GL: () => (
    <>
      {hBands(['#FFFFFF', '#D00C33'])}
      <path d="M6.8 10a5.6 5.6 0 0 1 11.2 0z" fill="#D00C33" />
      <path d="M6.8 10a5.6 5.6 0 0 0 11.2 0z" fill="#FFFFFF" />
    </>
  ),
  'ES-CT': () => hBands(['#FCDD09', '#DA121A', '#FCDD09', '#DA121A', '#FCDD09', '#DA121A', '#FCDD09', '#DA121A', '#FCDD09']),
  'ES-PV': () => (
    <>
      <rect width={W} height={H} fill="#D52B1E" />
      <path d="M0 0L30 20M30 0L0 20" stroke="#FFFFFF" strokeWidth="1.6" />
      <path d="M0 10H30M15 0V20" stroke="#009B48" strokeWidth="2" />
      <path d="M0 10H30M15 0V20" stroke="#FFFFFF" strokeWidth="0" />
    </>
  ),
  'ES-GA': () => (
    <>
      <rect width={W} height={H} fill="#FFFFFF" />
      <path d="M0 0H4.6L30 17V20H25.4L0 3Z" fill="#0066B3" />
    </>
  ),
  'GB-WLS': () => (
    <>
      {hBands(['#FFFFFF', '#00AB39'])}
      <path d="M7 12.6q2-5.6 6-5.2l3-2.6 1.2 2.4q3.2-.8 5.8 1.6 1.4 1.4.6 3.2-2.6.4-4 1.6l-1.4-1.6q-3 1.2-5.8.8L9 14.8z" fill="#D30731" stroke="#8A0420" strokeWidth="0.35" />
    </>
  ),
  'GB-SCT': () => (
    <>
      <rect width={W} height={H} fill="#0065BD" />
      <path d="M0 0L30 20M30 0L0 20" stroke="#FFFFFF" strokeWidth="3.2" />
    </>
  ),
  'FR-BRE': () => (
    <>
      {hBands(['#000000', '#FFFFFF', '#000000', '#FFFFFF', '#000000', '#FFFFFF', '#000000', '#FFFFFF', '#000000'])}
      <rect width="11.2" height="11.2" fill="#FFFFFF" />
      {[[2.4, 2.4], [5.6, 2.4], [8.8, 2.4], [4, 6.4], [7.2, 6.4], [2.4, 9.6]].map(([x, y], i) => <path key={i} d={`M${x} ${y - 1.1}l.5 1.1h-1z M${x - .45} ${y}h.9v1h-.9z`} fill="#000" />)}
    </>
  ),
  'FR-OCC': () => (
    <>
      <rect width={W} height={H} fill="#D3141B" />
      <circle cx="15" cy="10" r="5.4" fill="none" stroke="#FCDD09" strokeWidth="1.4" />
      <path d="M15 1.6V18.4M6.6 10H23.4" stroke="#FCDD09" strokeWidth="1.8" />
      {[[15, 1.6], [15, 18.4], [6.6, 10], [23.4, 10]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.4" fill="#FCDD09" />)}
    </>
  ),
  'FR-COR': () => (
    <>
      <rect width={W} height={H} fill="#FFFFFF" />
      <path d="M11.4 11.6q-.2-4.8 3.6-5.6 4-.8 5.2 3.2l1.4 1.2-1.8.6q-.4 2.6-3.2 3.4l-.6 1.4-2-.8q-2.4-.6-2.6-3.4z" fill="#111" />
      <path d="M11.8 8.2q4-2.6 8.2.4l-.4 1.4q-3.8-2.4-7.6-.4z" fill="#fff" stroke="#999" strokeWidth="0.25" />
    </>
  ),
  'NL-FRY': () => (
    <>
      <rect width={W} height={H} fill="#FFFFFF" />
      <path d="M0 3.6L30 -3.6V1L0 8.2Z" fill="#21468B" />
      <path d="M0 11.2L30 4V8.6L0 15.8Z" fill="#21468B" />
      <path d="M0 18.8L30 11.6V16.2L0 23.4Z" fill="#21468B" />
      {[[5, 11.4], [10.5, 10.4], [16, 9.6], [21.5, 8.2], [26.5, 7]].map(([x, y], i) => <path key={i} d={`M${x} ${y - 1.5}l1.5 1.5l-1.5 1.5l-1.5 -1.5z`} fill="#E1000F" />)}
    </>
  ),
  'CH-GR': () => (
    <>
      {vBands(['#7D8590', '#FFFFFF', '#2F6DB5'])}
      <circle cx="15" cy="10" r="3" fill="none" stroke="#6B7280" strokeWidth="0.8" />
    </>
  ),
}

// Language codes used by the interface menu -> country flag shown for them.
export const LANGUAGE_FLAG_CODES = {
  ru: 'RU', en: 'US', vi: 'VN', ky: 'KG', kk: 'KZ', uz: 'UZ', de: 'DE', fr: 'FR', es: 'ES', pt: 'BR', tr: 'TR', ko: 'KR', ja: 'JP', zh: 'CN',
  ar: 'SA', hi: 'IN', it: 'IT', pl: 'PL', nl: 'NL', sv: 'SE', da: 'DK', no: 'NO', fi: 'FI', he: 'IL', th: 'TH', id: 'ID', ms: 'MY', tl: 'PH',
  cs: 'CZ', sk: 'SK', hu: 'HU', ro: 'RO', bg: 'BG', hr: 'HR', sr: 'RS', sl: 'SI', et: 'EE', lv: 'LV', lt: 'LT', el: 'GR', uk: 'UA', be: 'BY', hy: 'AM', az: 'AZ',
  ca: 'ES-CT', eu: 'ES-PV', gl: 'ES-GA', fa: 'IR', ur: 'PK', bn: 'BD', ta: 'IN', te: 'IN', mr: 'IN', gu: 'IN', kn: 'IN', ml: 'IN', pa: 'IN', or: 'IN', as: 'IN',
  ne: 'NP', si: 'LK', my: 'MM', km: 'KH', lo: 'LA', ka: 'GE', am: 'ET', sw: 'KE', yo: 'NG', ig: 'NG', ha: 'NG', zu: 'ZA', af: 'ZA', sq: 'AL', mk: 'MK', mt: 'MT',
  is: 'IS', ga: 'IE', cy: 'GB-WLS', gd: 'GB-SCT', br: 'FR-BRE', oc: 'FR-OCC', co: 'FR-COR', fy: 'NL-FRY', lb: 'LU', rm: 'CH-GR', fo: 'FO', kl: 'GL',
}

export const SUPPORTED_FLAG_CODES = Object.freeze(Object.keys(FLAGS))

function Globe() {
  return (
    <>
      <rect width={W} height={H} fill="#1E3A5F" />
      <circle cx="15" cy="10" r="7.2" fill="none" stroke="#9CC9F5" strokeWidth="0.9" />
      <ellipse cx="15" cy="10" rx="3" ry="7.2" fill="none" stroke="#9CC9F5" strokeWidth="0.8" />
      <path d="M7.8 10H22.2M9 6.2H21M9 13.8H21" stroke="#9CC9F5" strokeWidth="0.8" />
    </>
  )
}

// Inline vector flag. `code` is an ISO 3166-1 alpha-2 country code; unknown/ANON/OTHER codes render a globe.
function CountryFlag({ code, className = 'h-4 w-6', title, rounded = true, bordered = true, ...rest }) {
  const normalized = typeof code === 'string' ? code.trim().toUpperCase().replace(/_/g, '-') : ''
  const resolved = normalized === 'UK' ? 'GB' : normalized
  const Flag = FLAGS[resolved] || null
  const label = title || (Flag ? resolved : 'Страна не указана')
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-flag={Flag ? resolved : 'XX'}
      className={`inline-block shrink-0 overflow-hidden align-middle ${rounded ? 'rounded-[3px]' : ''} ${bordered ? 'ring-1 ring-black/15' : ''} ${className}`}
      {...rest}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        {Flag ? Flag() : Globe()}
      </svg>
    </span>
  )
}

export default memo(CountryFlag)
