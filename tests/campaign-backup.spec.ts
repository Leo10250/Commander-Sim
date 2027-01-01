import { bankTalents } from './players'
import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { act, shot } from './players'
import type { SaveInfo } from '../src/campaignStore'

async function head(page: Page) {
  return page.evaluate(() => new Promise<{ revision: number; info: SaveInfo; previous?: SaveInfo } | undefined>((resolve, reject) => {
    const db = indexedDB.open('commander-sim', 1)
    db.onerror = () => reject(db.error)
    db.onsuccess = () => {
      const read = db.result.transaction('campaign').objectStore('campaign').get('head')
      read.onsuccess = () => resolve(read.result)
      read.onerror = () => reject(read.error)
      db.result.close()
    }
  }))
}

test('replacing a backup switches between the original and expanded map in one tab', async ({ page }) => {
  test.skip(!!process.env.PLAY_URL, 'Needs local campaign checkpoint and disposable storage')
  const panel = page.locator('#campaign-backup')
  // The restored homecoming hero may still have unspent skill points.
  await bankTalents(page)
  const field = async () => {
    await expect(page.locator('#road-goal')).toBeVisible()
    return page.evaluate(async () => {
      const source = '/src/game/model.ts'
      const { FIELD }: typeof import('../src/game/model') = await import(source)
      return [FIELD.width, FIELD.height]
    })
  }
  const backup = async () => {
    await page.getByRole('button', { name: 'Game menu' }).click()
    await act(page, 'saveLeave').click()
    await act(page, 'localSave').click()
    const download = page.waitForEvent('download')
    await panel.getByRole('link', { name: 'Export backup' }).click()
    const file = await (await download).path()
    await panel.getByRole('button', { name: 'Close' }).click()
    return file
  }
  await page.goto('./?world=homecoming')
  await act(page, 'start').click()
  await expect(page.locator('#road-use')).toContainText('Captain Aldric')
  expect(await field()).toEqual([8600, 7600])
  const old = await backup()
  await act(page, 'solo').click()
  await act(page, 'start').click()
  expect(await field()).toEqual([10240, 9216])
  page.once('dialog', d => d.accept())
  const large = await backup()
  for (const [file, dimensions] of [[old, [8600, 7600]], [large, [10240, 9216]]] as const) {
    await act(page, 'localSave').click()
    await panel.locator('input').setInputFiles(file)
    await panel.getByRole('button', {name: 'Replace save'}).click()
    await expect(panel).toBeHidden()
    await act(page, 'continueKingdom').click()
    expect(await field()).toEqual(dimensions)
    if (file === old) {
      await expect(page.locator('#road-use')).toContainText('Captain Aldric')
      await page.getByRole('button', { name: 'Game menu' }).click()
      await act(page, 'saveLeave').click()
    }
  }
})

test('local backups move between browser profiles without silently replacing progress', async ({ page, browser, baseURL }) => {
  test.skip(!!process.env.PLAY_URL, 'Needs local campaign checkpoint and disposable storage')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'storage', {value: {
      persisted: async () => false,
      persist: async () => {
        document.documentElement.dataset.requested = 'yes'
        throw new Error('Permission declined')
      },
    }})
  })
  await page.goto('./?world=homecoming')
  await act(page, 'start').click()
  await expect(page.locator('#road-use')).toContainText('Captain Aldric')
  await page.keyboard.press('Escape')
  await expect(page.locator('html')).not.toHaveAttribute('data-requested', 'yes')
  await act(page, 'saveLeave').click()
  await expect(act(page, 'continueKingdom')).toContainText('Ashwick')
  await expect(page.locator('html')).toHaveAttribute('data-requested', 'yes')
  const before = (await head(page))!
  await act(page, 'localSave').click()
  const panel = page.locator('#campaign-backup')
  await expect(panel).toContainText('Last saved')
  await shot(page, 'backup-export')
  const download = page.waitForEvent('download')
  await panel.getByRole('link', { name: 'Export backup' }).click()
  const file = await (await download).path()
  const bytes = await readFile(file)
  expect(JSON.parse(gunzipSync(bytes).toString()).tick).toBe(before.info.tick)

  const input = panel.locator('input')
  await input.setInputFiles({name: 'damaged.gz', mimeType: 'application/gzip', buffer: bytes.subarray(0, 80)})
  await expect(panel.getByRole('status')).toContainText('Nothing changed')
  expect(await head(page)).toEqual(before)
  await input.setInputFiles(file)
  await expect(panel.getByRole('status')).toContainText('Replace your local save')
  await panel.getByRole('button', {name: 'Cancel'}).click()
  expect(await head(page)).toEqual(before)
  // Fail after the new bytes were queued, before their header commits.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(value, key) {
      if (this.name === 'campaign' && key === 'head') {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Full', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  await input.setInputFiles(file)
  await panel.getByRole('button', {name: 'Replace save'}).click()
  await expect(panel.getByRole('status')).toContainText('storage is full')
  expect(await head(page)).toEqual(before)
  await input.setInputFiles(file)
  await panel.getByRole('button', {name: 'Replace save'}).click()
  await expect(panel).toBeHidden()
  const after = (await head(page))!
  expect(after.info.id).not.toBe(before.info.id)
  expect(after.previous).toEqual(before.info)
  expect(after.info.tick).toBe(before.info.tick)

  const phone = await browser.newPage({baseURL, locale: 'zh-CN', hasTouch: true, viewport: {width: 320, height: 568}})
  phone.on('pageerror', error => errors.push(error.message))
  try {
    await phone.goto('./')
    await act(phone, 'localSave').tap()
    const mobile = phone.locator('#campaign-backup')
    await expect(mobile).toContainText('本机暂无存档')
    await mobile.locator('input').setInputFiles(file)
    const confirm = mobile.getByRole('button', {name: '确认导入'})
    await expect(confirm).toBeVisible()
    expect(await head(phone)).toBeUndefined()
    for (const viewport of [{width: 320, height: 568}, {width: 844, height: 390}]) {
      await phone.setViewportSize(viewport)
      await shot(phone, 'backup-phone-' + viewport.width)
      await expect(confirm).toBeInViewport({ratio: 1})
    }
    await confirm.tap()
    await expect(mobile).toBeHidden()
    await phone.reload()
    await act(phone, 'localSave').tap()
    const second = phone.waitForEvent('download')
    await mobile.getByRole('link', {name: '导出备份'}).tap()
    expect((await readFile(await (await second).path())).equals(bytes)).toBe(true)
    await mobile.getByRole('button', {name: '关闭'}).tap()
    await act(phone, 'continueKingdom').tap()
    await expect(phone.locator('#road-use')).toContainText('Aldric')
    expect((await head(phone))?.info.tick).toBe(before.info.tick)
  } finally { await phone.close() }
  expect(errors).toEqual([])
})
