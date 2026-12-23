const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const net = require('node:net')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const { chromium } = require('playwright')

const clientDir = path.resolve(__dirname, '..')
const viteBin = path.join(clientDir, 'node_modules/vite/bin/vite.js')

async function getFreePort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}

async function waitForServer(baseUrl, processRef) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < 30000) {
    if (processRef.exitCode !== null) throw new Error(`Vite dev server exited with code ${processRef.exitCode}`)
    try {
      const response = await fetch(baseUrl)
      if (response.ok) return
    } catch {}
    await delay(250)
  }
  throw new Error(`Vite dev server did not become ready at ${baseUrl}`)
}

async function makeMove(page, from, to) {
  await page.locator(`rect[data-square="${from}"]`).click()
  await page.locator(`rect[data-square="${to}"]`).click()
}

async function main() {
  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const viteCommand = process.env.E2E_PREVIEW === '1' ? 'preview' : 'dev'
  const devServer = spawn(process.execPath, [viteBin, viteCommand, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: clientDir,
    stdio: 'inherit',
  })
  let browser
  try {
    await waitForServer(baseUrl, devServer)
    browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    const browserErrors = []
    page.on('pageerror', (error) => browserErrors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text())
    })
    await page.addInitScript(() => {
      localStorage.clear()
      sessionStorage.clear()
      localStorage.setItem('komaru_lang', 'ru')
      localStorage.setItem('komaru_lang_manual', '1')
      localStorage.setItem('komaru_country_manual', '1')
    })
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    await page.getByText('Играть как гость', { exact: true }).click()
    await page.getByText('Задачи', { exact: true }).click()

    await page.getByRole('tab', { name: /Задача дня/ }).click()
    await page.getByRole('heading', { name: 'Задача дня' }).waitFor()
    await page.getByText('Награда за решение: 5 монет', { exact: true }).waitFor()

    await page.getByRole('tab', { name: /Соло-шахматы/ }).click()
    await page.getByRole('heading', { name: 'Оставьте одну фигуру' }).waitFor()
    await page.getByRole('button', { name: /король \(e1\)/ }).click()
    await page.getByRole('button', { name: /ладья \(e2\)/ }).click()
    await page.getByRole('button', { name: /король \(e2\)/ }).click()
    await page.getByRole('button', { name: /конь \(e3\)/ }).click()
    await page.getByText('Уровень пройден: осталась одна фигура.', { exact: true }).waitFor()

    await page.getByRole('tab', { name: /Пуш задач/ }).click()
    await page.getByRole('button', { name: /Выживание/ }).click()
    await page.getByRole('button', { name: 'Начать' }).click()
    await page.getByTestId('chessboard').waitFor()
    for (let mistake = 1; mistake <= 2; mistake += 1) {
      await makeMove(page, 'g1', 'f3')
      await page.getByText(`${mistake}/3`, { exact: true }).first().waitFor()
    }
    await makeMove(page, 'g1', 'f3')
    await page.getByText(/ошибок: 3\/3/).waitFor()
    await page.getByText(/Забег завершён/).waitFor()
    assert.deepEqual(browserErrors, [], 'the puzzle modes should render without browser errors')
    console.log('PASS daily panel, Solo Chess capture sequence, and three-mistake survival flow')
  } finally {
    if (browser) await browser.close()
    devServer.kill('SIGTERM')
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
