import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
const channel =
  process.env.PW_CHANNEL ||
  (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined)
const browser = await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader'] })
try {
  const cdp = await browser.newBrowserCDPSession(),
    info = await cdp.send('SystemInfo.getInfo')
  const report = {
    browser: browser.version(),
    headless: true,
    devices: info.gpu.devices.map(({ vendorString, deviceString, driverVersion }) => ({
      vendorString,
      deviceString,
      driverVersion,
    })),
    runs: [],
  }
  for (const width of [1440, 1920]) {
    const height = width === 1440 ? 900 : 1080,
      page = await browser.newPage({ viewport: { width, height } })
    await page.goto('http://127.0.0.1:4173/')
    await page.waitForSelector('.map-label.selected')
    await page.waitForTimeout(650)
    const canvas = page.locator('canvas'),
      box = await canvas.boundingBox(),
      x = box.x + box.width * 0.45,
      y = box.y + box.height * 0.54
    const sample = (ms) =>
      page.evaluate(
        (ms) =>
          new Promise((resolve) => {
            const intervals = []
            let last = performance.now()
            const start = last
            requestAnimationFrame(function collect(t) {
              if (t > last) intervals.push(t - last)
              last = t
              if (t - start < ms) requestAnimationFrame(collect)
              else {
                intervals.sort((a, b) => a - b)
                resolve({
                  frames: intervals.length,
                  elapsedMs: Math.round(t - start),
                  meanFps: +((intervals.length * 1000) / (t - start)).toFixed(1),
                  p95FrameMs: +intervals[Math.floor(intervals.length * 0.95)].toFixed(2),
                })
              }
            })
          }),
        ms,
      )
    await page.mouse.move(x, y)
    await page.mouse.down()
    const duringOrbit = sample(2300)
    for (let i = 0; i < 55; i++) {
      await page.mouse.move(x + 95 * Math.sin(i / 12), y + 32 * Math.cos(i / 12))
      await page.waitForTimeout(32)
    }
    await page.mouse.up()
    const orbit = await duringOrbit,
      labels = await page.locator('.map-label:visible').count()
    const start = performance.now()
    for (const name of ['Venus', 'Mars', 'Earth', 'Jupiter', 'Earth']) {
      await page.locator('.body-row').filter({ hasText: name }).first().click()
      await page.getByRole('button', { name: 'Focus camera', exact: true }).click()
      await page.waitForTimeout(220)
    }
    const focusCycleMs = Math.round(performance.now() - start)
    await page.getByRole('link', { name: 'Prediction', exact: true }).click()
    await page.waitForSelector('.ca-value')
    await page.getByLabel('Horizon').selectOption('365')
    const longRun = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const button = Array.from(document.querySelectorAll('button')).find(
            (b) => b.textContent.trim() === 'Run prediction',
          )
          const started = performance.now()
          let frames = 0,
            maxGap = 0,
            last = started
          button.click()
          requestAnimationFrame(function poll(t) {
            frames++
            maxGap = Math.max(maxGap, t - last)
            last = t
            const footer = document.querySelector('.run-footer')?.innerText || ''
            if (footer.includes('Completed in'))
              resolve({
                wallMs: Math.round(performance.now() - started),
                frames,
                maxFrameMs: +maxGap.toFixed(2),
                workerStatus: footer.split('\n')[0],
              })
            else requestAnimationFrame(poll)
          })
        }),
    )
    const times = []
    for (const name of ['Alerts', 'Explore', 'Prediction', 'Explore']) {
      const t = performance.now()
      await page.getByRole('link', { name, exact: true }).click()
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      )
      times.push(Math.round(performance.now() - t))
    }
    report.runs.push({
      width,
      height,
      backend: (await page.locator('.statusbar').innerText()).split('\n')[0],
      adapter: await page.locator('.statusbar>span').first().getAttribute('title'),
      viewport: { width: box.width, height: box.height },
      visibleLabels: labels,
      orbit,
      focusCycleMs,
      longRun,
      routeSwitchMs: times,
    })
    await page.close()
  }
  const dest = resolve('../docs/performance.json')
  await writeFile(dest, JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
