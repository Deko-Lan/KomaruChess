// Small runtime polyfills for older mobile browsers / WebViews (a missing method used to leave a black screen).
const define = (target, name, value) => {
  if (!target[name]) Object.defineProperty(target, name, { value, writable: true, configurable: true })
}
const at = function at(index) {
  let position = Math.trunc(index) || 0
  if (position < 0) position += this.length
  return position < 0 || position >= this.length ? undefined : this[position]
}
define(Array.prototype, 'at', at)
define(String.prototype, 'at', at)
define(Array.prototype, 'findLast', function findLast(predicate, thisArg) {
  for (let index = this.length - 1; index >= 0; index -= 1) if (predicate.call(thisArg, this[index], index, this)) return this[index]
  return undefined
})
define(Array.prototype, 'findLastIndex', function findLastIndex(predicate, thisArg) {
  for (let index = this.length - 1; index >= 0; index -= 1) if (predicate.call(thisArg, this[index], index, this)) return index
  return -1
})
define(Object, 'hasOwn', (object, key) => Object.prototype.hasOwnProperty.call(object, key))
define(String.prototype, 'replaceAll', function replaceAll(search, replacement) {
  if (search instanceof RegExp) return this.replace(search, replacement)
  return this.split(String(search)).join(replacement)
})
if (typeof globalThis.structuredClone !== 'function') globalThis.structuredClone = value => (value === undefined ? value : JSON.parse(JSON.stringify(value)))
if (globalThis.crypto && !globalThis.crypto.randomUUID) {
  globalThis.crypto.randomUUID = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const random = (Math.random() * 16) | 0
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16)
  })
}
