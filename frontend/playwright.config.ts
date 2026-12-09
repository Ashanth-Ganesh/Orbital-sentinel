import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const releaseDir = process.env.ORBITAL_RELEASE_DIR
const origin = 'http://127.0.0.1:' + (releaseDir ? '4174' : '4173')
const siteUrl = process.env.ORBITAL_TEST_URL

export default defineConfig({
  testDir: 'e2e',
  timeout: process.env.ORBITAL_VSCODE_CDP ? 120000 : 60000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: siteUrl ?? origin + '/',
    viewport: { width: 1440, height: 900 },
    channel:
      process.env.PW_CHANNEL ||
      (process.platform === 'win32' &&
      existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
        ? 'chrome'
        : undefined),
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer:
    siteUrl && !releaseDir
      ? undefined
      : {
          command: releaseDir
            ? (process.platform === 'win32' ? 'py -3' : 'python3') +
              ' -m http.server 4174 --bind 127.0.0.1'
            : 'npm run preview -- --port 4173 --strictPort',
          cwd: releaseDir ? resolve(releaseDir) : undefined,
          url: origin,
          reuseExistingServer: !releaseDir,
          stderr: 'ignore',
        },
})
