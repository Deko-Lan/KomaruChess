import { memo, useId, useState } from 'react'
import { PORTRAIT_PHOTOS } from '../utils/botPhotos'

// Flat vector portraits for bots. Every bot gets its own character: skin, hair, outfit, accessory and backdrop
// are either set explicitly (named bots) or derived from the bot id, so a bot always looks the same.

const SKINS = ['#F2C9A5', '#E8B58E', '#D69A6B', '#B97A4F', '#8D5A3B', '#F6D7BE']
const HAIRS = ['#1B1B1F', '#3A2A1E', '#6B4423', '#A66A2C', '#C9A227', '#8A8F98', '#B5301F', '#2B2D42']
const OUTFITS = ['#27506B', '#3E2F5B', '#1F5F4A', '#7A2E3B', '#355070', '#6D597A', '#2F4858', '#5B3A29', '#26547C', '#4A4E69']
const BACKDROPS = [['#1E4E73', '#0A1824'], ['#3B2A57', '#0E0A18'], ['#1D4D3F', '#08140F'], ['#58303F', '#150B11'], ['#27497A', '#0A1626'], ['#5A4522', '#15110A']]
const HAIR_STYLES = ['short', 'side', 'curly', 'short', 'side', 'bald', 'short']
const FEMALE_HAIR_STYLES = ['long', 'bob', 'long', 'bob', 'curly']
// Strict gender of every character: women get long/bob hair, lashes, lips and earrings; men never get long hair or lashes.
export const FEMALE_BOT_IDS = new Set(['bot15', 'botez', 'beth', 'hou', 'assaubayeva', 'polgar', 'kosteniuk'])
const OUTFIT_STYLES = ['suit', 'suit', 'hoodie', 'tee']
const MOODS = ['smile', 'smile', 'serious', 'grin']

const PORTRAIT_OVERRIDES = {
  zak: { skin: '#F6D7BE', hair: '#C9A227', hairStyle: 'short', outfit: '#E0A526', outfitStyle: 'tee', accessory: 'propeller', mood: 'grin', back: BACKDROPS[5] },
  kitten: { skin: '#F2C9A5', hair: '#8A8F98', hairStyle: 'curly', outfit: '#B06AB3', outfitStyle: 'hoodie', accessory: 'catears', mood: 'grin', back: BACKDROPS[1] },
  bot1: { skin: '#E8B58E', hair: '#3A2A1E', hairStyle: 'short', outfit: '#3B4A2F', outfitStyle: 'hoodie', accessory: 'tankhelm', mood: 'serious', back: BACKDROPS[2] },
  bot2: { skin: '#F2C9A5', hair: '#6B4423', hairStyle: 'short', outfit: '#6C7A89', outfitStyle: 'armor', accessory: 'knighthelm', mood: 'serious', back: BACKDROPS[4] },
  bot3: { skin: '#D69A6B', hair: '#1B1B1F', hairStyle: 'short', outfit: '#6D2E5B', outfitStyle: 'robe', accessory: 'mitre', beard: 'full', mood: 'smile', back: BACKDROPS[1] },
  bot4: { skin: '#E8B58E', hair: '#B5301F', hairStyle: 'side', outfit: '#6B6F7A', outfitStyle: 'armor', accessory: 'tower', mood: 'smile', back: BACKDROPS[0] },
  bot5: { skin: '#F2C9A5', hair: '#8A8F98', hairStyle: 'bald', outfit: '#7A2E3B', outfitStyle: 'robe', accessory: 'crown', beard: 'full', mood: 'serious', back: BACKDROPS[3] },
  bot7: { skin: '#D69A6B', hair: '#1B1B1F', hairStyle: 'short', outfit: '#2B2D42', outfitStyle: 'hoodie', glasses: true, mood: 'grin', back: BACKDROPS[4] },
  bot8: { skin: '#F6D7BE', hair: '#3A2A1E', hairStyle: 'side', outfit: '#264653', outfitStyle: 'suit', glasses: true, mood: 'serious', back: BACKDROPS[0] },
  bot9: { skin: '#E8B58E', hair: '#8A8F98', hairStyle: 'bald', outfit: '#5B3A29', outfitStyle: 'suit', glasses: true, beard: 'full', mood: 'smile', back: BACKDROPS[5] },
  bot10: { skin: '#F2C9A5', hair: '#8A8F98', hairStyle: 'long', outfit: '#3E2F5B', outfitStyle: 'robe', accessory: 'wizard', beard: 'full', mood: 'smile', back: BACKDROPS[1] },
  bot11: { skin: '#D69A6B', hair: '#2B2D42', hairStyle: 'side', outfit: '#1F2937', outfitStyle: 'suit', accessory: 'laurel', mood: 'serious', back: BACKDROPS[3] },
  magnus: { skin: '#F6D7BE', hair: '#6B4423', hairStyle: 'side', outfit: '#1F3A5F', outfitStyle: 'suit', mood: 'serious', back: BACKDROPS[4] },
  hikaru: { skin: '#E8B58E', hair: '#1B1B1F', hairStyle: 'short', outfit: '#1F2937', outfitStyle: 'hoodie', accessory: 'headset', mood: 'grin', back: BACKDROPS[1] },
  alireza: { skin: '#D69A6B', hair: '#1B1B1F', hairStyle: 'curly', outfit: '#7A2E3B', outfitStyle: 'tee', beard: 'stubble', mood: 'serious', back: BACKDROPS[3] },
  kasparov: { skin: '#E8B58E', hair: '#3A2A1E', hairStyle: 'side', outfit: '#15202B', outfitStyle: 'suit', brows: 'strong', mood: 'serious', back: BACKDROPS[0] },
  nepomniachtchi: { skin: '#F2C9A5', hair: '#3A2A1E', hairStyle: 'side', outfit: '#355070', outfitStyle: 'hoodie', glasses: true, beard: 'stubble', mood: 'grin', back: BACKDROPS[2] },
  botez: { skin: '#F2C9A5', hair: '#6B4423', hairStyle: 'long', outfit: '#B06AB3', outfitStyle: 'tee', accessory: 'headset', mood: 'smile', back: BACKDROPS[1] },
  gotham: { skin: '#E8B58E', hair: '#1B1B1F', hairStyle: 'short', outfit: '#15202B', outfitStyle: 'suit', beard: 'stubble', mood: 'grin', back: BACKDROPS[4] },
  beth: { skin: '#F6D7BE', hair: '#B5301F', hairStyle: 'long', outfit: '#1D4D3F', outfitStyle: 'robe', mood: 'serious', back: BACKDROPS[2] },
  bot15: { skin: '#F2C9A5', hair: '#8A8F98', hairStyle: 'bob', outfit: '#6D597A', outfitStyle: 'tee', glasses: true, mood: 'smile', back: BACKDROPS[3] },
  bot21: { skin: '#E8B58E', hair: '#3A2A1E', hairStyle: 'short', outfit: '#1F2937', outfitStyle: 'suit', beard: 'stubble', accessory: 'whistle', mood: 'smile', back: BACKDROPS[0] },
  hou: { skin: '#F2C9A5', hair: '#1B1B1F', hairStyle: 'long', outfit: '#7A2E3B', outfitStyle: 'suit', mood: 'smile', back: BACKDROPS[3] },
  assaubayeva: { skin: '#F2C9A5', hair: '#1B1B1F', hairStyle: 'bob', outfit: '#355070', outfitStyle: 'tee', mood: 'smile', back: BACKDROPS[4] },
  fabiano: { skin: '#F2C9A5', hair: '#3A2A1E', hairStyle: 'side', outfit: '#1F2937', outfitStyle: 'suit', mood: 'smile', back: BACKDROPS[0] },
  ding: { skin: '#E8B58E', hair: '#1B1B1F', hairStyle: 'short', outfit: '#2F4858', outfitStyle: 'suit', glasses: true, mood: 'smile', back: BACKDROPS[2] },
  gukesh: { skin: '#D69A6B', hair: '#1B1B1F', hairStyle: 'short', outfit: '#355070', outfitStyle: 'tee', mood: 'smile', back: BACKDROPS[4] },
  nodirbek: { skin: '#E8B58E', hair: '#1B1B1F', hairStyle: 'short', outfit: '#1F5F4A', outfitStyle: 'hoodie', beard: 'stubble', mood: 'serious', back: BACKDROPS[2] },
  aronian: { skin: '#E8B58E', hair: '#1B1B1F', hairStyle: 'curly', outfit: '#26547C', outfitStyle: 'suit', beard: 'stubble', mood: 'smile', back: BACKDROPS[0] },
  mamedyarov: { skin: '#E8B58E', hair: '#1B1B1F', hairStyle: 'short', outfit: '#7A2E3B', outfitStyle: 'suit', beard: 'stubble', brows: 'strong', mood: 'serious', back: BACKDROPS[3] },
  mvl: { skin: '#F2C9A5', hair: '#3A2A1E', hairStyle: 'side', outfit: '#264653', outfitStyle: 'suit', mood: 'smile', back: BACKDROPS[4] },
  keymer: { skin: '#F6D7BE', hair: '#6B4423', hairStyle: 'short', outfit: '#3E2F5B', outfitStyle: 'hoodie', mood: 'smile', back: BACKDROPS[1] },
  anand: { skin: '#B97A4F', hair: '#8A8F98', hairStyle: 'short', outfit: '#1F3A5F', outfitStyle: 'suit', beard: 'stubble', mood: 'smile', back: BACKDROPS[5] },
  kramnik: { skin: '#F2C9A5', hair: '#8A8F98', hairStyle: 'short', outfit: '#15202B', outfitStyle: 'suit', mood: 'serious', back: BACKDROPS[0] },
  fischer: { skin: '#F2C9A5', hair: '#3A2A1E', hairStyle: 'side', outfit: '#2B2D42', outfitStyle: 'suit', brows: 'strong', mood: 'serious', back: BACKDROPS[5] },
  ivanchuk: { skin: '#F2C9A5', hair: '#8A8F98', hairStyle: 'side', outfit: '#5B3A29', outfitStyle: 'suit', glasses: true, beard: 'stubble', mood: 'smile', back: BACKDROPS[2] },
  vallejo: { skin: '#E8B58E', hair: '#1B1B1F', hairStyle: 'short', outfit: '#7A2E3B', outfitStyle: 'suit', mood: 'smile', back: BACKDROPS[3] },
  adams: { skin: '#F6D7BE', hair: '#C9A227', hairStyle: 'short', outfit: '#27506B', outfitStyle: 'suit', mood: 'serious', back: BACKDROPS[0] },
}

function hashString(text) {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function makeRng(seed) {
  let state = seed || 1
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export function getPortraitSpec(bot = {}) {
  if (bot.isStockfish) return { robot: true, hue: Math.max(0, 200 - ((Number(bot.level) || 1) - 1) * 9) }
  const key = String(bot.id || bot.name || bot.avatar || 'bot')
  const rng = makeRng(hashString(key))
  const pick = list => list[Math.floor(rng() * list.length)]
  const female = FEMALE_BOT_IDS.has(bot.id) || bot.gender === 'f'
  const generated = {
    female,
    skin: pick(SKINS),
    hair: pick(HAIRS),
    hairStyle: pick(female ? FEMALE_HAIR_STYLES : HAIR_STYLES),
    outfit: pick(OUTFITS),
    outfitStyle: pick(OUTFIT_STYLES),
    back: pick(BACKDROPS),
    beard: !female && rng() < 0.22 ? (rng() < 0.5 ? 'full' : 'stubble') : null,
    glasses: rng() < 0.28,
    accessory: rng() < 0.18 ? pick(['cap', 'headset']) : null,
    mood: pick(MOODS),
  }
  if (bot.isExclusive) generated.accessory = generated.accessory || 'hood'
  return { ...generated, ...(PORTRAIT_OVERRIDES[bot.id] || {}) }
}

const darken = (hex, amount = 0.25) => {
  const value = hex.replace('#', '')
  const channels = [0, 2, 4].map(offset => Math.max(0, Math.round(parseInt(value.slice(offset, offset + 2), 16) * (1 - amount))))
  return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`
}

function Hair({ style, color }) {
  switch (style) {
    case 'short': return <path d="M30 42 C28 24 38 16 48 16 C58 16 68 24 66 42 C64 33 58 28 48 28 C38 28 32 33 30 42Z" fill={color} />
    case 'side': return <path d="M30 44 C27 22 40 14 52 16 C63 18 69 28 66 44 C63 34 55 27 43 28 C37 29 32 35 30 44Z" fill={color} />
    case 'curly': return <g fill={color}>{[[33, 31], [40, 23], [48, 20], [56, 23], [63, 31], [30, 40], [66, 40], [37, 28], [59, 28]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="7" />)}</g>
    case 'bob': return <path d="M29 48 C27 25 38 16 48 16 C58 16 69 25 67 48 C64 34 57 27 48 27 C39 27 32 34 29 48Z" fill={color} />
    case 'long': return <path d="M31 40 C30 28 38 22 48 22 C58 22 66 28 65 40 C62 32 56 29 48 29 C40 29 34 32 31 40Z" fill={color} />
    default: return null
  }
}

function Accessory({ kind, spec }) {
  switch (kind) {
    case 'crown': return <g><path d="M35 24 L36 11 L42 17 L48 8 L54 17 L60 11 L61 24Z" fill="#E7B93B" stroke="#8A6A12" strokeWidth="1" strokeLinejoin="round" /><circle cx="48" cy="14" r="1.6" fill="#D63F5C" /><circle cx="39" cy="19" r="1.1" fill="#3F8FD6" /><circle cx="57" cy="19" r="1.1" fill="#3F8FD6" /></g>
    case 'laurel': return <g fill="none" stroke="#5FAE4B" strokeWidth="2.4" strokeLinecap="round"><path d="M33 30 C31 22 36 17 43 16" /><path d="M63 30 C65 22 60 17 53 16" /><path d="M34 26 l-3 -2 M36 21 l-3 -1 M39 18 l-2 -2 M62 26 l3 -2 M60 21 l3 -1 M57 18 l2 -2" strokeWidth="1.6" /></g>
    case 'knighthelm': return <g><path d="M29 47 C26 20 39 11 48 11 C57 11 70 20 67 47 L62 47 L62 35 L34 35 L34 47Z" fill="#A9B4C0" stroke="#5B6672" strokeWidth="1.2" /><rect x="34" y="33" width="28" height="4" rx="2" fill="#5B6672" /><path d="M48 11 C51 1 62 2 67 9 C60 7 55 9 51 14Z" fill="#C8362C" /></g>
    case 'tankhelm': return <g><path d="M29 40 C27 21 38 15 48 15 C58 15 69 21 67 40 C62 31 35 31 29 40Z" fill="#3B4A2F" stroke="#222B1A" strokeWidth="1.2" /><circle cx="41" cy="27" r="5" fill="#1A1A1A" stroke="#9AA28A" strokeWidth="1.4" /><circle cx="55" cy="27" r="5" fill="#1A1A1A" stroke="#9AA28A" strokeWidth="1.4" /><circle cx="39.5" cy="25.5" r="1.4" fill="#7FD1E8" /><circle cx="53.5" cy="25.5" r="1.4" fill="#7FD1E8" /></g>
    case 'mitre': return <g><path d="M34 28 C34 16 41 7 48 2 C55 7 62 16 62 28Z" fill="#F4EFE6" stroke="#B38B1F" strokeWidth="1.2" /><path d="M48 6 V28" stroke="#C99A22" strokeWidth="2.4" /><rect x="33" y="25" width="30" height="4.5" rx="1.5" fill="#C99A22" /><path d="M48 9 v6 M45 12 h6" stroke="#B3261E" strokeWidth="1.6" /></g>
    case 'tower': return <g fill="#8B8F98" stroke="#555A63" strokeWidth="1"><rect x="36" y="11" width="24" height="16" /><rect x="36" y="6" width="6" height="6" /><rect x="45" y="6" width="6" height="6" /><rect x="54" y="6" width="6" height="6" /><path d="M42 27 v-8 M54 27 v-8" stroke="#555A63" /></g>
    case 'wizard': return <g><path d="M27 31 L50 3 L69 31Z" fill="#4B3A8F" stroke="#2A2060" strokeWidth="1.2" /><ellipse cx="48" cy="31" rx="25" ry="4.5" fill="#4B3A8F" stroke="#2A2060" strokeWidth="1.2" /><circle cx="46" cy="19" r="1.6" fill="#F6D860" /><circle cx="55" cy="25" r="1.2" fill="#F6D860" /></g>
    case 'cap': return <g><path d="M30 37 C29 22 39 17 48 17 C58 17 67 22 66 37Z" fill="#C8362C" stroke="#8A1F18" strokeWidth="1.2" /><path d="M63 34 L82 38 C82 41 66 41 63 39Z" fill="#8A1F18" /></g>
    case 'propeller': return <g><path d="M30 37 C29 23 39 18 48 18 C58 18 67 23 66 37Z" fill="#E0A526" stroke="#8A6A12" strokeWidth="1.2" /><rect x="46" y="12" width="4" height="7" fill="#C8362C" /><path d="M36 11 C42 8 46 10 48 12 C46 14 40 14 36 11Z M60 11 C54 8 50 10 48 12 C50 14 56 14 60 11Z" fill="#3F8FD6" /></g>
    case 'catears': return <g fill={spec.hair} stroke={darken(spec.hair)} strokeWidth="1"><path d="M31 32 L33 14 L44 24Z" /><path d="M65 32 L63 14 L52 24Z" /></g>
    case 'whistle': return <g><path d="M40 72 Q48 84 56 72" fill="none" stroke="#9AA2AE" strokeWidth="1.4" /><rect x="44" y="80" width="9" height="5" rx="2.5" fill="#E7B93B" stroke="#8A6A12" strokeWidth=".8" /></g>
    case 'headset': return <g fill="none" stroke="#1F2937" strokeWidth="3" strokeLinecap="round"><path d="M30 46 C26 12 70 12 66 46" /><rect x="27" y="40" width="5" height="11" rx="2" fill="#1F2937" /><rect x="64" y="40" width="5" height="11" rx="2" fill="#1F2937" /><path d="M29 52 Q31 62 42 61" strokeWidth="2" /><circle cx="43" cy="61" r="2.4" fill="#1F2937" stroke="none" /></g>
    case 'hood': return <path d="M26 56 C22 22 38 12 48 12 C58 12 74 22 70 56 C68 36 60 26 48 26 C36 26 28 36 26 56Z" fill={darken(spec.outfit, 0.15)} />
    default: return null
  }
}

function Outfit({ style, color }) {
  const dark = darken(color, 0.3)
  switch (style) {
    case 'hoodie': return <g><path d="M8 96 C10 80 26 72 42 70 L54 70 C70 72 86 80 88 96Z" fill={color} /><path d="M32 72 C38 82 58 82 64 72 C62 78 34 78 32 72Z" fill={dark} /><path d="M44 80 v10 M52 80 v10" stroke="#E5E7EB" strokeWidth="1.6" strokeLinecap="round" /></g>
    case 'tee': return <g><path d="M8 96 C10 80 26 72 42 70 L54 70 C70 72 86 80 88 96Z" fill={color} /><path d="M38 70 C42 78 54 78 58 70" fill="none" stroke={dark} strokeWidth="2.4" /></g>
    case 'armor': return <g><path d="M8 96 C10 80 26 72 42 70 L54 70 C70 72 86 80 88 96Z" fill={color} stroke={dark} strokeWidth="1.2" /><path d="M20 84 C28 78 36 76 42 76 M76 84 C68 78 60 76 54 76" stroke="#D5DAE0" strokeWidth="2" fill="none" /><circle cx="48" cy="86" r="3" fill="#E7B93B" /></g>
    case 'robe': return <g><path d="M8 96 C10 80 26 72 42 70 L54 70 C70 72 86 80 88 96Z" fill={color} /><path d="M42 70 L48 96 L54 70Z" fill="#E7B93B" opacity=".9" /><path d="M36 72 L48 96 M60 72 L48 96" stroke={dark} strokeWidth="1.6" /></g>
    default: return <g><path d="M8 96 C10 80 26 72 42 70 L54 70 C70 72 86 80 88 96Z" fill={color} /><path d="M41 70 L48 84 L55 70Z" fill="#F3F4F6" /><path d="M46.5 76 H49.5 L50.5 92 L48 95 L45.5 92Z" fill="#00B4D8" /></g>
  }
}

function Face({ spec }) {
  const skinShade = darken(spec.skin, 0.18)
  const brow = spec.brows === 'strong' ? 2.6 : spec.female ? 1.3 : 1.8
  const lip = spec.female ? '#C2415C' : '#7A2E2E'
  const mouth = spec.mood === 'serious'
    ? <path d="M43 56 H53" stroke={lip} strokeWidth="1.6" strokeLinecap="round" />
    : spec.mood === 'grin'
      ? <path d="M41 54 Q48 62 55 54 Q48 57 41 54Z" fill="#FFFFFF" stroke={lip} strokeWidth="1.3" strokeLinejoin="round" />
      : <path d="M42 55 Q48 60 54 55" fill="none" stroke={lip} strokeWidth="1.7" strokeLinecap="round" />
  return (
    <g>
      <ellipse cx="31" cy="44" rx="3" ry="4.5" fill={spec.skin} stroke={skinShade} strokeWidth=".8" />
      <ellipse cx="65" cy="44" rx="3" ry="4.5" fill={spec.skin} stroke={skinShade} strokeWidth=".8" />
      <ellipse cx="48" cy="42" rx="17" ry="20" fill={spec.skin} />
      <path d="M31 50 C32 62 40 66 48 66 C56 66 64 62 65 50 C62 58 56 62 48 62 C40 62 34 58 31 50Z" fill={skinShade} opacity=".28" />
      <ellipse cx="41" cy="43" rx="2" ry="2.5" fill="#171717" />
      <ellipse cx="55" cy="43" rx="2" ry="2.5" fill="#171717" />
      <circle cx="41.7" cy="42.2" r=".7" fill="#fff" />
      <circle cx="55.7" cy="42.2" r=".7" fill="#fff" />
      {spec.female && (
        <g>
          <path d="M38.8 41.6 l-2.2 -1.4 M39 43 l-2.4 -.2 M57.2 41.6 l2.2 -1.4 M57 43 l2.4 -.2" fill="none" stroke="#171717" strokeWidth="1.1" strokeLinecap="round" />
          <circle cx="37" cy="50" r="3" fill="#F28B9B" opacity=".28" /><circle cx="59" cy="50" r="3" fill="#F28B9B" opacity=".28" />
          <circle cx="31" cy="50" r="1.7" fill="#E7B93B" /><circle cx="65" cy="50" r="1.7" fill="#E7B93B" />
        </g>
      )}
      <path d="M36.5 37.5 Q41 35 45.5 37.5 M50.5 37.5 Q55 35 59.5 37.5" fill="none" stroke={spec.hair} strokeWidth={brow} strokeLinecap="round" />
      <path d="M48 44 L46.4 50.5 Q48 52 49.8 50.5" fill="none" stroke={skinShade} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      {mouth}
    </g>
  )
}

function Beard({ kind, color }) {
  if (!kind) return null
  const opacity = kind === 'stubble' ? 0.38 : 0.96
  return (
    <g fill={color} opacity={opacity}>
      <path d="M31 48 C31 65 40 70 48 70 C56 70 65 65 65 48 C62 58 56 61 48 61 C40 61 34 58 31 48Z" />
      {kind === 'full' && <path d="M40 53 Q48 49 56 53 Q48 57 40 53Z" />}
    </g>
  )
}

function Glasses() {
  return (
    <g fill="rgba(255,255,255,.1)" stroke="#111827" strokeWidth="1.5">
      <circle cx="41" cy="43" r="5.6" />
      <circle cx="55" cy="43" r="5.6" />
      <path d="M46.6 43 H49.4 M35.4 42 L31.5 41 M60.6 42 L64.5 41" fill="none" />
    </g>
  )
}

// Stockfish: a spotted fish on a rounded green-and-cream chessboard, with a faint neural network drawn over the squares.
function StockfishPortrait({ gradientId, label, className }) {
  const nodes = [[9, 12], [28, 7], [49, 13], [72, 8], [88, 19], [12, 80], [34, 88], [60, 84], [84, 78]]
  const links = [[0, 1], [1, 2], [2, 3], [3, 4], [1, 3], [5, 6], [6, 7], [7, 8], [6, 8], [0, 5]]
  const spots = [[37, 44, 2.6], [46, 50, 2.1], [53, 41, 1.9], [34, 55, 1.6], [57, 54, 2.3], [44, 37, 1.5], [49, 59, 1.5], [41, 49, 1.2]]
  return (
    <svg viewBox="0 0 96 96" className={`h-full w-full ${className}`} role="img" aria-label={label} data-portrait="stockfish">
      <defs>
        <clipPath id={`${gradientId}-clip`}><rect width="96" height="96" rx="20" /></clipPath>
        <linearGradient id={`${gradientId}-body`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6FA3C9" /><stop offset=".55" stopColor="#3F78A6" /><stop offset="1" stopColor="#24557F" /></linearGradient>
      </defs>
      <g clipPath={`url(#${gradientId}-clip)`}>
        {Array.from({ length: 36 }, (_, i) => {
          const row = Math.floor(i / 6)
          const col = i % 6
          return <rect key={i} x={col * 16} y={row * 16} width="16" height="16" fill={(row + col) % 2 === 0 ? '#EEEED2' : '#769656'} />
        })}
        <g stroke="#0F3B2A" strokeOpacity=".38" strokeWidth=".9">{links.map(([from, to], i) => <line key={i} x1={nodes[from][0]} y1={nodes[from][1]} x2={nodes[to][0]} y2={nodes[to][1]} />)}</g>
        <g fill="#0F3B2A" fillOpacity=".55">{nodes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.9" />)}</g>
        <ellipse cx="48" cy="52" rx="38" ry="23" fill="#0B2E22" opacity=".16" />
        <path d="M12 50 C20 34 44 28 62 38 L80 27 L75 50 L80 73 L62 62 C44 72 20 66 12 50 Z" fill={`url(#${gradientId}-body)`} stroke="#173F63" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M13 52 C24 63 44 69 62 61 L62 62 C44 72 20 66 12 50 Z" fill="#E4EEF6" opacity=".85" />
        <path d="M33 34 C39 19 53 21 57 36 Z" fill="#2B6391" stroke="#173F63" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M41 66 C43 76 52 77 55 66 Z" fill="#2B6391" stroke="#173F63" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M30 52 C37 49 42 56 34 60 Z" fill="#8FBBDD" stroke="#173F63" strokeWidth=".9" strokeLinejoin="round" />
        <path d="M66 41 L79 33 M67 50 H74 M66 59 L79 67" stroke="#173F63" strokeWidth=".8" strokeOpacity=".7" fill="none" />
        <path d="M28 40 C24 46 24 55 28 61" fill="none" stroke="#173F63" strokeWidth="1.2" strokeLinecap="round" />
        {spots.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#14395A" opacity=".62" />)}
        <circle cx="21" cy="46" r="3.5" fill="#fff" stroke="#173F63" strokeWidth=".9" />
        <circle cx="21.6" cy="46.2" r="1.9" fill="#0B1620" />
        <circle cx="22.3" cy="45.4" r=".7" fill="#fff" />
        <path d="M12.5 52 Q16 55 19.5 53.5" fill="none" stroke="#173F63" strokeWidth="1" strokeLinecap="round" />
      </g>
      <rect x=".5" y=".5" width="95" height="95" rx="19.5" fill="none" stroke="#0F3B2A" strokeOpacity=".5" />
    </svg>
  )
}

function VectorPortrait({ bot, className = '' }) {
  const gradientId = `bp${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const spec = getPortraitSpec(bot || {})
  const label = bot?.name ? `Портрет: ${bot.name}` : 'Портрет бота'
  if (spec.robot) return <StockfishPortrait gradientId={gradientId} label={label} className={className} />
  const [backTop, backBottom] = spec.back
  return (
    <svg viewBox="0 0 96 96" className={`h-full w-full ${className}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={`${gradientId}-bg`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={backTop} /><stop offset="1" stopColor={backBottom} /></linearGradient>
        <radialGradient id={`${gradientId}-glow`} cx=".5" cy=".38" r=".6"><stop offset="0" stopColor="#FFFFFF" stopOpacity=".22" /><stop offset="1" stopColor="#FFFFFF" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="96" height="96" fill={`url(#${gradientId}-bg)`} />
      <rect width="96" height="96" fill={`url(#${gradientId}-glow)`} />
      <g opacity=".07" fill="#fff">{[0, 1, 2, 3].map(row => [0, 1, 2, 3].map(col => (row + col) % 2 === 0 ? <rect key={`${row}-${col}`} x={col * 8} y={64 + row * 8} width="8" height="8" /> : null))}</g>
      {spec.hairStyle === 'long' && <path d="M27 46 C23 18 40 12 48 12 C58 12 73 20 69 46 L72 78 L24 78Z" fill={spec.hair} />}
      {spec.hairStyle === 'bob' && <path d="M27 48 C24 18 40 11 48 11 C58 11 72 18 69 48 L70 66 C62 71 34 71 26 66Z" fill={spec.hair} />}
      {spec.accessory === 'hood' && <Accessory kind="hood" spec={spec} />}
      <Outfit style={spec.outfitStyle} color={spec.outfit} />
      <rect x="42" y="58" width="12" height="14" rx="3" fill={darken(spec.skin, 0.14)} />
      <Face spec={spec} />
      <Beard kind={spec.beard} color={spec.hair} />
      <Hair style={spec.hairStyle} color={spec.hair} />
      {spec.glasses && <Glasses />}
      {spec.accessory && spec.accessory !== 'hood' && <Accessory kind={spec.accessory} spec={spec} />}
    </svg>
  )
}



// Real photographs (public/portraits, 200x200) for the grandmasters and celebrities that have one; everyone else keeps the drawn portrait.
function BotPortrait({ bot, className = '' }) {
  const photo = bot?.isStockfish ? null : PORTRAIT_PHOTOS[bot?.id]
  const [failedPhoto, setFailedPhoto] = useState(null)
  if (photo && failedPhoto !== photo) {
    return <img src={`/portraits/${photo}`} alt={`Портрет: ${bot.name}`} data-portrait="photo" loading="lazy" decoding="async" draggable={false} onError={() => setFailedPhoto(photo)} className={`h-full w-full object-cover object-top ${className}`} />
  }
  return <VectorPortrait bot={bot} className={className} />
}

export default memo(BotPortrait)
