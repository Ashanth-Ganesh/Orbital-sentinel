import { chromium, test as base } from '@playwright/test'

// The optional endpoint belongs to a dedicated VS Code test window. Each journey
// opens a real Integrated Browser editor so injected faults end with that tab.
const endpoint = process.env.ORBITAL_VSCODE_CDP
export const test = endpoint
  ? base.extend({
      page: async ({ baseURL }, use) => {
        const browser = await chromium.connectOverCDP(endpoint)
        try {
          const context = browser.contexts()[0]
          const ide = context.pages().find((page) => page.url().endsWith('/workbench.html'))
          if (!ide || !baseURL) throw Error('A VS Code workbench and application URL are required.')
          await ide.keyboard.press('F1')
          const palette = ide.locator('.quick-input-widget input:visible').first()
          await palette.fill('>Browser: Open Integrated Browser')
          await ide
            .locator('.quick-input-list .label-name:visible')
            .filter({ hasText: /Open Integrated Browser/i })
            .first()
            .waitFor()
          const opened = context.waitForEvent('page')
          await palette.press('Enter')
          const address = ide.getByRole('textbox', { name: 'Search or enter URL' })
          const initial = new URL('mark.svg', baseURL).href
          await address.fill(initial)
          await address.press('Enter')
          const page = await opened
          try {
            await page.waitForURL(initial)
            await page.evaluate(() => localStorage.removeItem('orbital-preferences'))
            await page.setViewportSize({ width: 1440, height: 900 })
            await use(page)
          } finally {
            if (!page.isClosed()) await page.close()
          }
        } finally {
          await browser.close()
        }
      },
    })
  : base

export function appUrl(suffix = '') {
  return new URL('./' + suffix, test.info().project.use.baseURL).href
}

export { expect, type Page } from '@playwright/test'
