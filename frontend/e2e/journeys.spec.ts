import { appUrl, expect, test, type Page } from './browser'
const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page, baseURL }) => {
  const site = new URL(baseURL!)
  errors.set(page, [])
  page.on('pageerror', (e) => errors.get(page)!.push(e.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === site.origin && url.pathname.startsWith(site.pathname)) return route.continue()
    errors.get(page)!.push('Request outside the application path: ' + url.href)
    return route.abort()
  })
})
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
})
const open = async (p: Page, hash = '') => {
  await p.goto(appUrl(hash))
  await expect(p.locator('.catalog,.alerts-panel,.control-panel').first()).toBeAttached()
}
test('offline catalog, keyboard selection, camera, layers and bounded playback', async ({ page: p }) => {
  await open(p)
  await expect(p.locator('.map-label.selected')).toHaveText('Earth')
  const q = p.getByRole('textbox', { name: 'Search objects' })
  await q.fill('399')
  await expect(p.locator('.body-row')).toHaveCount(1)
  await p.locator('.body-row').click()
  await p.getByRole('button', { name: 'Focus camera', exact: true }).click()
  await q.fill('Mars')
  await p.locator('.body-row').focus()
  await p.keyboard.press('Enter')
  await expect(p.locator('.hero-text h3')).toHaveText('Mars')
  await q.fill('impossible object')
  await expect(p.getByText('No matching objects.')).toBeVisible()
  await q.fill('')
  await p.getByRole('button', { name: 'Reset camera', exact: true }).click()
  await p.getByRole('button', { name: 'Layers', exact: true }).click()
  await p.getByLabel('Object labels', { exact: true }).uncheck()
  await expect(p.locator('.map-label:visible')).toHaveCount(0)
  await p.getByLabel('Orbital paths / guides', { exact: true }).uncheck()
  await p.getByLabel('Object labels', { exact: true }).check()
  await p.getByRole('button', { name: 'Layers', exact: true }).click()
  const epoch = p.getByLabel('Playback epoch TDB'),
    start = await epoch.inputValue()
  await p.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(epoch).not.toHaveValue(start)
  await p.getByRole('button', { name: 'Pause', exact: true }).click()
  await p.getByRole('slider').focus()
  await p.keyboard.press('End')
  await expect(epoch).toHaveValue('2030-06-01T00:00')
  await p.getByRole('button', { name: 'Step forward', exact: true }).click()
  await expect(epoch).toHaveValue('2030-06-01T00:00')
  await p.getByRole('button', { name: 'Reset epoch', exact: true }).click()
  await expect(epoch).toHaveValue(start)
})
test('archived event selection synchronizes date, risk details, filters, and a sandbox analogue', async ({
  page: p,
}) => {
  await open(p, '#alerts')
  await p.getByRole('table').getByRole('button', { name: 'Apophis', exact: true }).click()
  await expect(p.locator('.event-detail h3')).toHaveText('Apophis')
  await expect(p.getByLabel('Playback epoch TDB')).toHaveValue('2029-04-13T21:46')
  await expect(p.locator('.event-detail')).toContainText('38,013 km')
  await expect(p.locator('.view-foot')).toContainText('physical radii')
  await p.getByRole('button', { name: 'Layers', exact: true }).click()
  await p.getByLabel('Tracked small bodies').uncheck()
  await expect(p.locator('.legend')).not.toContainText('Apophis path')
  await p.getByLabel('Tracked small bodies').check()
  await p.getByLabel('Render scale').selectOption('Illustrative')
  await expect(p.locator('.view-foot')).toContainText('radii exaggerated')
  await p.getByRole('button', { name: 'Layers', exact: true }).click()
  await p.getByRole('button', { name: 'Sentry archive' }).click()
  await p.getByRole('button', { name: '1994 GK', exact: true }).click()
  await expect(p.locator('.event-detail')).toContainText('0.006996%')
  await p.getByRole('button', { name: 'Close approaches' }).click()
  await p.getByRole('button', { name: 'Filters', exact: true }).click()
  await p.getByRole('combobox', { name: 'Target', exact: true }).selectOption('moon')
  await expect(p.getByText('No close approaches match these filters.')).toBeVisible()
  await p.getByRole('button', { name: 'Reset', exact: true }).click()
  await p.getByRole('table').getByRole('button', { name: 'Apophis', exact: true }).click()
  await p.getByRole('button', { name: 'Open in Prediction' }).click()
  await expect(p.locator('.ca-value')).toBeVisible()
  await p.getByRole('button', { name: 'Initial state & physical properties' }).click()
  await expect(p.getByLabel('Body name')).toHaveValue('Sandbox copy · Apophis')
})
test('all planetary selections, catalog sorting and observing-site samples', async ({ page: p }) => {
  await open(p)
  await p.getByLabel('Object type').selectOption('Planets')
  const rows = p.locator('.body-row')
  await expect(rows).toHaveCount(8)
  for (const name of ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']) {
    await rows.filter({ hasText: name }).click()
    await expect(p.locator('.hero-text h3')).toHaveText(name)
  }
  await p.getByLabel('Sort objects').click()
  await p.getByLabel('Sort by').selectOption('Name')
  await expect(rows.first()).toContainText('Earth')
  await rows.filter({ hasText: 'Mars' }).click()
  await p.getByText('Observer visibility', { exact: true }).click()
  await expect(p.locator('.observer')).toContainText('Elongation')
  const before = await p.locator('.observer .note').first().innerText()
  await p.getByLabel('Observer site').selectOption('Greenwich')
  await expect(p.locator('.observer .note').first()).not.toHaveText(before)
  await p.getByLabel('Minimum altitude').selectOption('30')
  await p.getByRole('slider').focus()
  await p.keyboard.press('End')
  await expect(p.locator('.observer strong')).toHaveText('Unknown')
})
test('real worker flyby, impulse comparison, stale results, linked chart and deterministic impact', async ({
  page: p,
}) => {
  await open(p, '#prediction')
  await expect(p.locator('.outcome')).toContainText('No impact in simulated interval')
  const original = await p.locator('.ca-value').innerText()
  await p.getByLabel('Delta v Y (m/s)').fill('330')
  await expect(p.locator('.run-footer')).toContainText('Parameters changed')
  await p.getByRole('button', { name: 'Run prediction' }).click()
  await expect(p.locator('.ca-value')).not.toHaveText(original)
  await p.getByRole('switch').uncheck()
  const baseline = await p.locator('.ca-value').innerText()
  await p.getByRole('switch').check()
  await expect(p.locator('.ca-value')).not.toHaveText(baseline)
  const before = await p.getByLabel('Playback epoch TDB').inputValue()
  await p.getByRole('button', { name: 'Distance chart, seek timeline' }).click()
  await expect(p.getByLabel('Playback epoch TDB')).not.toHaveValue(before)
  await p.getByLabel('Time after start (hours)').fill('-1')
  await p.getByRole('button', { name: 'Run prediction' }).click()
  await expect(p.locator('.run-footer .warning')).toBeVisible()
  await expect(p.locator('.ca-value')).toBeVisible()
  await p.getByRole('combobox', { name: 'Test body', exact: true }).selectOption('DEMO-EARTH-IMPACT')
  await p.getByRole('button', { name: 'Run prediction' }).click()
  await p.getByRole('switch').uncheck()
  await expect(p.locator('.outcome')).toContainText('Projected impact')
})
test('cancel a long worker run, keep previous result, reset and persist display preferences', async ({
  page: p,
}) => {
  await open(p, '#prediction')
  await expect(p.locator('.ca-value')).toBeVisible()
  const old = await p.locator('.ca-value').innerText()
  await p.getByLabel('Horizon').selectOption('365')
  // Same-task clicks exercise cancellation before any platform can finish the worker.
  await p.evaluate(() => {
    const find = (s: string) =>
      Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === s)!
    find('Run prediction').click()
    queueMicrotask(() => find('Cancel run').click())
  })
  await expect(p.getByRole('button', { name: 'Run prediction' })).toBeVisible()
  await expect(p.locator('.ca-value')).toHaveText(old)
  await p.getByRole('button', { name: 'Reset simulation' }).click()
  await expect(p.getByLabel('Horizon')).toHaveValue('7')
  await p.getByRole('button', { name: 'Settings and sources' }).click()
  await p.getByLabel('Graphics quality').selectOption('Low')
  await p.getByLabel('Show frame rate').check()
  await p.getByRole('button', { name: 'Close settings' }).click()
  await p.reload()
  await p.getByRole('button', { name: 'Settings and sources' }).click()
  await expect(p.getByLabel('Graphics quality')).toHaveValue('Low')
  await expect(p.getByLabel('Show frame rate')).toBeChecked()
})
test('a custom body is visible before running and follows its path during playback', async ({
  page: p,
}) => {
  await open(p, '#prediction')
  await expect(p.locator('.ca-value')).toBeVisible()
  await p.getByRole('combobox', { name: 'Test body', exact: true }).selectOption('CUSTOM')
  const label = p.locator('.test-body-label')
  const follow = p.getByRole('button', { name: 'Follow test body' })
  await expect(label).toHaveText('Custom body · initial position')
  await p.getByLabel('Body name').fill('Aster test')
  await expect(label).toHaveText('Aster test · initial position')
  await expect(follow).toHaveAttribute('aria-pressed', 'true')
  await p.getByRole('combobox', { name: 'Target', exact: true }).selectOption('moon')
  await expect(p.locator('.frame-badge')).toContainText('Moon-relative')
  await p.getByRole('combobox', { name: 'Target', exact: true }).selectOption('earth')
  await expect(p.locator('.legend')).toContainText('Last run')
  await expect(p.getByRole('button', { name: 'Closest approach', exact: true })).toBeHidden()
  await p.getByRole('button', { name: 'Layers', exact: true }).click()
  await p.getByLabel('Prediction paths').uncheck()
  await p.getByRole('button', { name: 'Layers', exact: true }).click()
  await expect(label).toBeVisible()
  await expect(p.getByRole('button', { name: 'Closest approach', exact: true })).toBeHidden()
  await p.getByLabel('Camera frame').selectOption('Heliocentric')
  await expect(p.locator('.frame-badge')).toContainText('Heliocentric')
  await expect(label).toBeVisible()
  await p.getByLabel('Camera frame').selectOption('Target-relative')
  await p.getByRole('button', { name: 'Run prediction' }).click()
  await expect(label).toHaveText('Aster test')
  await expect(label).toBeVisible()
  await follow.click()
  await expect(follow).toHaveAttribute('aria-pressed', 'false')
  const screenPosition = () =>
    label.evaluate((el) => (el.style.display === 'none' ? 'offscreen' : el.style.transform))
  const beforeStep = await screenPosition()
  await p.getByRole('button', { name: 'Step forward', exact: true }).click()
  await expect.poll(screenPosition).not.toBe(beforeStep)
  await follow.click()
  await expect(follow).toHaveAttribute('aria-pressed', 'true')
  await p.getByRole('slider').focus()
  await p.keyboard.press('End')
  const canvas = await p.locator('canvas').boundingBox()
  await expect
    .poll(async () => {
      const box = await label.boundingBox()
      return (
        !!box &&
        !!canvas &&
        box.x >= canvas.x &&
        box.y >= canvas.y &&
        box.x + box.width <= canvas.x + canvas.width &&
        box.y + box.height <= canvas.y + canvas.height
      )
    })
    .toBe(true)
  await p.getByRole('link', { name: 'Explore', exact: true }).click()
  await p.getByRole('textbox', { name: 'Search objects' }).fill('Aster test')
  await expect(p.getByText('No matching objects.')).toBeVisible()
  await expect(label).toBeHidden()
  await p.getByRole('link', { name: 'Prediction', exact: true }).click()
  await expect(label).toHaveText('Aster test')
  await expect(label).toBeVisible()
  await expect(follow).toHaveAttribute('aria-pressed', 'true')
})
test('forced WebGL backend and canvas picking', async ({ page: p }) => {
  await open(p, '?renderer=webgl')
  await expect(p.locator('.statusbar')).toContainText('WebGL 2')
  const label = p.locator('.map-label').filter({ hasText: /^Sun$/ })
  await expect(label).toBeVisible()
  const b = await label.boundingBox()
  const canvas = p.locator('canvas')
  const box = await canvas.boundingBox()
  // Sun is centered in the reset heliocentric view, independent of label and catalogue hit areas.
  expect(b).toBeTruthy()
  await p.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)
  await expect(p.locator('.hero-text h3')).toHaveText('Sun')
})
test('missing GPU, load failure, retry and data-only navigation', async ({ page: p }) => {
  await p.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true })
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type.includes('webgl') || type === 'webgpu') return null
      return Reflect.apply(get, this, [type, ...args])
    } as typeof get
  })
  await p.route('**/data/snapshot.json', (r) => r.fulfill({ status: 503, body: 'unavailable' }))
  await p.goto(appUrl())
  await expect(p.getByRole('button', { name: 'Retry snapshot' })).toBeVisible()
  await p.unroute('**/data/snapshot.json')
  await p.getByRole('button', { name: 'Retry snapshot' }).click()
  await expect(p.locator('.graphics-message')).toContainText('unavailable')
  await p.getByRole('link', { name: 'Alerts', exact: true }).click()
  await expect(p.locator('.event-detail')).toBeVisible()
})
test('compact desktop and mobile screens fit and expose every workspace', async ({ page: p }) => {
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: width === 390 ? 844 : 720 })
    await open(p)
    for (const name of ['Explore', 'Alerts', 'Prediction']) {
      await p.getByRole('link', { name, exact: true }).click()
      if (width === 390) {
        await p
          .locator('.mobile-tabs')
          .getByRole('button', { name: name === 'Explore' ? 'catalog' : 'details' })
          .click()
        await expect(
          p.locator(
            name === 'Explore' ? '.catalog' : name === 'Alerts' ? '.alerts-panel' : '.control-panel',
          ),
        ).toBeVisible()
        await p.locator('.mobile-tabs').getByRole('button', { name: 'view' }).click()
      }
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  }
})
test('a reported worker failure preserves completed paths and leaves the controls usable', async ({
  page: p,
}) => {
  await open(p, '#prediction')
  await expect(p.locator('.ca-value')).toBeVisible()
  const old = await p.locator('.ca-value').innerText()
  await p.evaluate(() => {
    class FailedWorker {
      onmessage: ((e: MessageEvent) => void) | null = null
      postMessage(message: { id: number }) {
        setTimeout(
          () =>
            this.onmessage?.(
              new MessageEvent('message', {
                data: { id: message.id, type: 'error', message: 'Fixture integration limit' },
              }),
            ),
          20,
        )
      }
      terminate() {}
    }
    Object.defineProperty(window, 'Worker', { value: FailedWorker, configurable: true })
  })
  await p.getByRole('button', { name: 'Run prediction' }).click()
  await expect(p.locator('.run-footer')).toContainText('Fixture integration limit')
  await expect(p.locator('.ca-value')).toHaveText(old)
})

test('the epoch field stays in sync with the clock when a date is outside coverage or cleared', async ({
  page: p,
}) => {
  await open(p)
  const epoch = p.getByLabel('Playback epoch TDB')
  const slider = p.getByRole('slider')
  await slider.focus()
  await p.keyboard.press('End')
  await epoch.fill('2031-01-01T00:00')
  await epoch.press('Tab')
  await expect(epoch).toHaveValue('2030-06-01T00:00')
  await epoch.fill('')
  await epoch.press('Tab')
  await expect(epoch).toHaveValue('2030-06-01T00:00')
  await epoch.fill('2028-06-25T01:01')
  await epoch.press('Tab')
  await p.getByRole('button', { name: 'Step backward' }).click()
  await expect(epoch).toHaveValue('2028-06-24T01:01')
  await p.getByLabel('Speed', { exact: true }).selectOption('604800')
  await p.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(epoch).not.toHaveValue('2028-06-24T01:01')
  await p.getByRole('button', { name: 'Pause', exact: true }).click()
})

test('catalog keyboard search opens the hidden catalog in a narrow editor', async ({ page: p }) => {
  await p.setViewportSize({ width: 715, height: 720 })
  await open(p)
  const search = p.getByLabel('Search objects')
  await expect(search).toBeHidden()
  await p.keyboard.press('/')
  await expect(search).toBeFocused()
  await search.fill('Apophis')
  await p.locator('.body-row').click()
  await p.locator('.mobile-tabs').getByRole('button', { name: 'inspector' }).click()
  await expect(p.locator('.hero-text h3')).toHaveText('Apophis')
  await p.getByRole('button', { name: 'Source & details' }).click()
  await expect(p.getByRole('link', { name: 'Source tables' })).toHaveAttribute('href', /apophis/)
  await p.locator('.next-event').click()
  await p.locator('.mobile-tabs').getByRole('button', { name: 'details' }).click()
  await expect(p.locator('.event-detail h3')).toHaveText('Apophis')
})

test('viewport controls zoom, orbit, change layer visibility and enter and exit fullscreen', async ({
  page: p,
}) => {
  await open(p)
  const earth = p.getByRole('button', { name: 'Earth', exact: true })
  await expect(earth).toBeVisible()
  const position = () => earth.evaluate((el) => el.style.transform)
  const home = await position()
  await p.getByRole('button', { name: 'Zoom in', exact: true }).click()
  await expect.poll(position).not.toBe(home)
  await p.getByRole('button', { name: 'Zoom out', exact: true }).click()
  await p.getByRole('button', { name: 'Reset camera', exact: true }).click()
  await expect.poll(position).toBe(home)
  const canvas = await p.locator('canvas').boundingBox()
  const x = canvas!.x + canvas!.width / 2,
    y = canvas!.y + canvas!.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 60, y + 20, { steps: 8 })
  await p.mouse.up()
  await expect.poll(position).not.toBe(home)
  await p.getByRole('button', { name: 'Reset camera', exact: true }).click()
  const layers = p.getByRole('button', { name: 'Layers', exact: true })
  await layers.click()
  await p.getByRole('checkbox', { name: 'Planets', exact: true }).uncheck()
  await expect(earth).toBeHidden()
  await p.getByRole('checkbox', { name: 'Planets', exact: true }).check()
  await expect(earth).toBeVisible()
  for (const name of [
    'Moons',
    'Tracked small bodies',
    'Illustrative asteroid belt',
    'Orbital paths / guides',
  ]) {
    const layer = p.getByRole('checkbox', { name, exact: true })
    await layer.uncheck()
    await expect(layer).not.toBeChecked()
    await layer.check()
  }
  await p.getByLabel('Render scale').selectOption('Physical')
  await expect(p.locator('.view-foot')).toContainText('physical radii')
  await layers.click()
  const follow = p.getByRole('button', { name: 'Follow selected object' })
  await follow.click()
  await expect(follow).toHaveAttribute('aria-pressed', 'true')
  await p.getByRole('button', { name: 'Step forward' }).click()
  await expect(earth).toBeVisible()
  const fullscreen = p.getByRole('button', { name: 'Toggle fullscreen' })
  const expanded = p.locator('.viewport:fullscreen, .viewport.expanded')
  await fullscreen.click()
  await expect(expanded).toBeVisible()
  await fullscreen.click()
  await expect(expanded).toHaveCount(0)
})

test('the distance chart seeks to its plotted coordinates after resizing and supports keyboard playback', async ({
  page: p,
}) => {
  await open(p, '#prediction')
  const chart = p.getByRole('button', { name: 'Distance chart, seek timeline' })
  const slider = p.getByRole('slider')
  const progress = () =>
    slider.evaluate(
      (el: HTMLInputElement) => (el.valueAsNumber - Number(el.min)) / (Number(el.max) - Number(el.min)),
    )
  for (const width of [1440, 1280, 390]) {
    await p.setViewportSize({ width, height: width === 390 ? 844 : 720 })
    await expect(chart).toBeVisible()
    const svg = chart.locator('svg')
    await expect
      .poll(() =>
        svg.evaluate((el: SVGSVGElement) =>
          Math.abs(el.viewBox.baseVal.width - el.getBoundingClientRect().width),
        ),
      )
      .toBeLessThan(1)
    const bounds = await svg.boundingBox()
    const axis = await svg
      .locator('line')
      .first()
      .evaluate((el) => {
        const box = el.getBoundingClientRect()
        return { left: box.left, width: box.width }
      })
    const clickX = Math.round(axis.left + 0.75 * axis.width)
    await p.mouse.click(clickX, bounds!.y + bounds!.height * 0.5)
    await expect
      .poll(async () => Math.abs(axis.left + (await progress()) * axis.width - clickX))
      .toBeLessThan(1)
    const clicked = await progress()
    await chart.press('ArrowRight')
    await expect.poll(progress).toBeCloseTo(clicked + 0.01, 4)
    await chart.press('ArrowLeft')
    await expect.poll(progress).toBeCloseTo(clicked, 4)
    await p.getByTitle('Seek closest approach').click()
    await expect.poll(progress).toBeLessThan(0.2)
  }
})

test('date and designation filters select archived encounters, scalar analogues and risk years', async ({
  page: p,
}) => {
  await open(p, '#alerts')
  await p.getByRole('button', { name: 'Filters', exact: true }).click()
  await p.getByLabel('From (TDB)').fill('2029-04-13')
  await p.getByLabel('Through (TDB)').fill('2029-04-13')
  await expect(p.locator('.table-select')).toHaveCount(1)
  await expect(p.locator('.event-detail h3')).toHaveText('Apophis')
  await p.getByRole('button', { name: 'Reset', exact: true }).click()
  const search = p.getByLabel('Filter designation')
  await search.fill('2001 WN5')
  await expect(p.locator('.event-detail h3')).toHaveText('2001 WN5')
  await expect(p.locator('.event-detail')).toContainText('assumed direction')
  await p.getByRole('button', { name: 'Open in Prediction' }).click()
  await expect(p.locator('.ca-value')).toBeVisible()
  await p.getByRole('button', { name: 'Initial state & physical properties' }).click()
  await expect(p.getByLabel('Body name')).toHaveValue('Flyby analogue · 2001 WN5')
  await p.getByRole('link', { name: 'Alerts', exact: true }).click()
  await p.getByRole('button', { name: 'Sentry archive' }).click()
  await p.getByRole('button', { name: 'Filters', exact: true }).click()
  await p.getByLabel('From (TDB)').fill('2114-01-01')
  await expect(p.locator('.table-select')).toHaveCount(1)
  await expect(p.locator('.event-detail h3')).toHaveText('2000 SB45')
  await search.fill('absent')
  await expect(p.getByText(/No matching entries/)).toBeVisible()
})

test('the lunar scenario and all four catalog copies run through the worker', async ({ page: p }) => {
  await open(p, '#prediction')
  await expect(p.locator('.ca-value')).toBeVisible()
  const body = p.getByRole('combobox', { name: 'Test body', exact: true })
  const run = p.getByRole('button', { name: 'Run prediction' })
  await body.selectOption('DEMO-LUNAR-FLYBY')
  await run.click()
  await expect(p.locator('.result-data .eyebrow')).toContainText('moon')
  await expect(p.locator('.frame-badge')).toContainText('Moon-relative')
  for (const [id, name, horizon] of [
    ['apophis', 'Apophis', '7'],
    ['ceres', 'Ceres', '30'],
    ['pallas', 'Pallas', '90'],
    ['juno', 'Juno', '365'],
  ]) {
    await p.getByRole('button', { name: 'Reset epoch' }).click()
    await body.selectOption('copy:' + id)
    await expect(p.getByLabel('Body name')).toHaveValue('Sandbox copy · ' + name)
    await p.getByLabel('Horizon').selectOption(horizon)
    await run.click()
    await expect(p.locator('.test-body-label')).toHaveText('Sandbox copy · ' + name)
    await expect(p.locator('.test-body-label')).toBeVisible()
    await expect(p.locator('.run-footer')).toContainText('Completed in')
    await expect(p.locator('.chart-hit polyline')).toHaveCount(2)
  }
})

test('settings reload the source, recover from a failure and leave the Prediction worker usable', async ({
  page: p,
}) => {
  await open(p, '#prediction')
  await expect(p.locator('.ca-value')).toBeVisible()
  await p.getByRole('button', { name: 'Settings and sources' }).click()
  await p.getByLabel('Graphics quality').selectOption('High')
  await p.getByLabel('Overview scale').selectOption('Physical')
  await p.getByLabel('Show frame rate').check()
  const dialog = p.getByRole('dialog')
  await expect(dialog.getByRole('link', { name: /credits/ })).toHaveAttribute(
    'href',
    /third-party-notices\.txt$/,
  )
  const bundled = dialog.getByRole('button', { name: 'Load bundled archive' })
  const api = dialog.getByRole('button', { name: 'Read local API cache' })
  if (process.env.ORBITAL_TEST_LOCAL_API === '1') {
    const loaded = p.waitForResponse((r) => new URL(r.url()).pathname === '/api/snapshot')
    await api.click()
    expect((await loaded).status()).toBe(200)
    await expect(p.locator('.source-indicator')).toHaveText(/local.*cache/i)
  }
  await p.route(
    '**/data/snapshot.json',
    (request) => request.fulfill({ status: 503, body: 'unavailable' }),
    { times: 1 },
  )
  await bundled.click()
  await expect(dialog.getByRole('status')).toContainText('Previous snapshot retained')
  await bundled.click()
  await expect(dialog.getByRole('status')).toHaveCount(0)
  await expect(p.locator('.source-indicator')).toHaveText('Bundled archive')
  await expect(p.locator('.run-footer')).toContainText('Completed in')
  await p.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(p.locator('.statusbar')).toContainText('FPS')
  await p.getByRole('button', { name: 'Run prediction' }).click()
  await expect(p.locator('.ca-value')).toBeVisible()
  await expect(p.locator('.run-footer')).toContainText('Completed in')
})
