// Every interface language must resolve to a drawn flag (no grey globe after switching language).
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const translations = fs.readFileSync(path.join(root, 'src/locales/translations.js'), 'utf8')
const flagsSource = fs.readFileSync(path.join(root, 'src/components/CountryFlag.jsx'), 'utf8')
const languagesBlock = translations.slice(translations.indexOf('export const LANGUAGES'))
const codes = [...languagesBlock.slice(0, languagesBlock.indexOf(']\n')).matchAll(/code:\s*'([^']+)'/g)].map(match => match[1])
const mapBlock = flagsSource.slice(flagsSource.indexOf('export const LANGUAGE_FLAG_CODES'), flagsSource.indexOf('export const SUPPORTED_FLAG_CODES'))
const mapped = Object.fromEntries([...mapBlock.matchAll(/\b(\w+): '([A-Z]{2}(?:-[A-Z]{2,3})?)'/g)].map(match => [match[1], match[2]]))
const flagsBlock = flagsSource.slice(flagsSource.indexOf('const FLAGS = {'), flagsSource.indexOf('export const LANGUAGE_FLAG_CODES'))
const drawn = new Set([...flagsBlock.matchAll(/^  (?:([A-Z]{2})|'([A-Z]{2}-[A-Z]{2,3})'): /gm)].map(match => match[1] || match[2]))
assert.ok(codes.length >= 80, `expected the full language list, found ${codes.length}`)
const broken = codes.filter(code => !mapped[code] || !drawn.has(mapped[code]))
assert.deepEqual(broken, [], `languages without a drawn flag: ${broken.join(', ')}`)
console.log(`PASS ${codes.length} interface languages all map to a drawn flag (${drawn.size} flags available).`)
