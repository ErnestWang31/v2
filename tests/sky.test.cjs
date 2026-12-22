const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')

const source = readFileSync(new URL('../site/portfolio/js/sky.js', `file://${__filename}`), 'utf8')
function skyAt(minute) {
  let currentMinute = minute
  const values = {}
  const listeners = {}
  const style = { setProperty: (key, value) => values[key] = value }
  const document = { documentElement: { style, classList: { toggle() {}, add() {} } }, hidden: false, addEventListener: (event, fn) => listeners[event] = fn }
  let tick
  runInNewContext(source, {
    Date: class extends Date { static now() { return new this().getTime() } constructor() { super(2026, 10, 25, 0, currentMinute) } },
    document,
    Event: class {},
    window: { addEventListener: document.addEventListener, dispatchEvent() {}, setInterval(fn, ms) { assert.equal(ms, 60_000); tick = fn } },
  })
  return { values, style, document, listeners, tick: () => tick(), setTime: (time) => currentMinute = time }
}
function luminance(css) {
  return css.match(/\d+/g).map(Number).reduce((sum, channel, i) => {
    const v = channel / 255
    return sum + (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]
  }, 0)
}

test('the whole daily cycle has readable text across all gradient stops', () => {
  for (let minute = 0; minute < 1440; minute++) {
    const { values } = skyAt(minute)
    const text = luminance(values['--text'])
    for (let stop = 0; stop < 3; stop++) {
      const background = luminance(values[`--sky-${stop}`])
      const contrast = (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05)
      assert.ok(contrast >= 4.5, `Minute ${minute}, gradient stop ${stop}: ${contrast}`)
    }
  }
})

test('daylight and night use appropriate colours and live updates cross midnight', () => {
  const sky = skyAt(13 * 60)
  assert.equal(sky.style.colorScheme, 'light')
  const day = sky.values['--sky-0']
  sky.setTime(23 * 60)
  sky.tick()
  assert.equal(sky.style.colorScheme, 'dark')
  assert.notEqual(sky.values['--sky-0'], day)
  sky.setTime(24 * 60)
  sky.tick()
  assert.equal(sky.values['--sky-0'], skyAt(0).values['--sky-0'])
})

test('returning to a hidden tab refreshes the sky immediately', () => {
  const sky = skyAt(0)
  sky.setTime(12 * 60)
  sky.document.hidden = true
  sky.listeners.visibilitychange()
  assert.equal(sky.style.colorScheme, 'dark')
  sky.document.hidden = false
  sky.listeners.visibilitychange()
  assert.equal(sky.style.colorScheme, 'light')
})

test('sky loops resume at the same wall-clock phase after back navigation', () => {
  const { document, listeners } = skyAt(0)
  const light = { animationName: 'sky-light-x', effect: { getTiming: () => ({ duration: 11000 }) } }
  const shade = { animationName: 'sky-shade-x', effect: { getTiming: () => ({ duration: 15000 }) } }
  const other = { animationName: 'unrelated', currentTime: 42 }
  document.getAnimations = () => [light, shade, other]
  listeners.DOMContentLoaded()
  const initial = [light.currentTime, shade.currentTime]
  const now = new Date(2026, 10, 25).getTime()
  assert.deepEqual(initial, [now % 22000, now % 30000])
  light.currentTime = shade.currentTime = -1
  listeners.pageshow({ persisted: true })
  assert.deepEqual([light.currentTime, shade.currentTime], initial)
  assert.equal(other.currentTime, 42)
})
