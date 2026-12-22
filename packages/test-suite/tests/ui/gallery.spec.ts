import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import { expect, test } from '@playwright/test'
import { auditModes, expectAccessible } from '../../setup/helpers/accessibility.js'

const dist = join(import.meta.dirname, '../../../ui/dist')
const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
const pages = [
  { path: 'foundations', ready: 'Colour, type and spacing shared by both apps.' },
  { path: 'actions', ready: 'Buttons, menus and dialogs.' },
  { path: 'forms', ready: 'Every control gets its label, hint and error from Field.' },
  { path: 'feedback', ready: 'Messages, status and waiting.' },
  { path: 'data', ready: 'Lists, details and tabs.' },
  { path: 'sign-in', ready: 'Welcome back' },
]

test.describe('UI kit', () => {
  test.describe.configure({ mode: 'default' })
  let server: Server
  let url: string

  test.beforeAll(async () => {
    server = createServer(async (request, response) => {
      const path = normalize(new URL(request.url || '/', 'http://localhost').pathname)
      const file = join(dist, path === '/' ? 'index.html' : path)
      try {
        const body = await readFile(file)
        response.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
        response.end(body)
      } catch {
        response.statusCode = 404
        response.end()
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
  })

  test.afterAll(async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  })

  for (const mode of auditModes) {
    test(`components are accessible and fit on ${mode.name}`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: mode.colorScheme })
      await page.setViewportSize({ width: mode.width, height: mode.height })
      for (const route of pages) {
        await test.step(route.path, async () => {
          await page.goto(`${url}#${route.path}`)
          await expectAccessible(page, route)
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth
          )
          expect.soft(overflow, `${route.path} overflow`).toBeLessThanOrEqual(0)
          await page.screenshot({
            path: testInfo.outputPath(`${route.path}.png`),
            fullPage: true,
          })
        })
      }
    })
  }

  test('confirm dialog traps focus, cancels with Escape and returns focus', async ({ page }) => {
    await page.goto(`${url}#actions`)
    const trigger = page.getByRole('button', { name: 'Ask to confirm' })
    await trigger.click()
    const dialog = page.getByRole('alertdialog', { name: 'Remove this passkey?' })
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await expectAccessible(page, { path: 'confirm dialog', ready: 'Remove this passkey?' })
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
    const menu = page.getByRole('button', { name: 'Actions for Ada' })
    await menu.click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(menu).toBeFocused()
    await trigger.click()
    await dialog.getByRole('button', { name: 'Remove passkey' }).click()
    await expect(page.getByText('Passkey removed').first()).toBeVisible()
  })

  test('fields connect their label, hint and error', async ({ page }) => {
    await page.goto(`${url}#forms`)
    const email = page.getByRole('textbox', { name: 'Email' })
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toHaveAccessibleDescription(/Enter an email address/)
    await page.getByRole('combobox', { name: 'Role' }).click()
    await page.getByRole('option', { name: 'Administrator' }).click()
    await expect(page.getByRole('combobox', { name: 'Role' })).toHaveText('Administrator')
  })

  test('mobile menu opens, navigates and closes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(url)
    await page.getByRole('button', { name: 'Open menu' }).click()
    const menu = page.getByRole('dialog', { name: 'DarkAuth' })
    await menu.getByRole('radio', { name: 'Dark' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-da-theme', 'dark')
    await menu.getByRole('link', { name: 'Forms' }).click()
    await expect(menu).toBeHidden()
    await expect(page.getByRole('heading', { level: 1, name: 'Forms' })).toBeVisible()
  })
})
