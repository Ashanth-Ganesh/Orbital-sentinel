import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
const scratch = process.argv.includes('--scratch')
const predictionOnly = process.argv.includes('--prediction')
const output = resolve('..', scratch ? '.work' : 'docs/screenshots')
await mkdir(output, { recursive: true })
const channel =
  process.env.PW_CHANNEL ||
  (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined)
const browser = await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader'] })
try {
  for (const [width, height] of scratch
    ? [[1440, 900]]
    : [
        [1440, 900],
        [1280, 720],
      ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    page.on('pageerror', (e) => console.error('Page error', e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') console.error('Console error', m.text())
    })
    await page.goto('http://127.0.0.1:4173/')
    await page.waitForSelector('.map-label.selected')
    await page.evaluate(() => document.fonts.ready)
    for (const name of scratch ? ['Explore'] : ['Explore', 'Alerts', 'Prediction']) {
      await page.getByRole('link', { name, exact: true }).click()
      if (predictionOnly && name !== 'Prediction') continue
      if (name === 'Prediction')
        await page.getByText('No impact in simulated interval', { exact: true }).first().waitFor()
      await page.waitForTimeout(900)
      await page.screenshot({
        path: resolve(output, name.toLowerCase() + (scratch ? '' : '-' + width) + '.png'),
      })
      if (name === 'Prediction' && width === 1440) {
        await page.getByRole('combobox', { name: 'Test body', exact: true }).selectOption('CUSTOM')
        await page.getByLabel('Body name').fill('Aster')
        await page.getByRole('button', { name: 'Aster · initial position', exact: true }).waitFor()
        await page.screenshot({ path: resolve(output, 'prediction-custom.png') })
      }
    }
    console.log(width, await page.locator('.statusbar').innerText())
    await page.close()
  }
} finally {
  await browser.close()
}
