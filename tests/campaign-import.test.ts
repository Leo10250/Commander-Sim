import assert from 'node:assert/strict'
import test from 'node:test'
import { gzipSync, gunzipSync } from 'node:zlib'
import { Battle } from '../src/game/battle'
import { CampaignSave, type ClientMemory } from '../src/game/campaignSave'
import { checkBackupGraph, MAX_BACKUP_BYTES, readBackup } from '../src/game/campaignImport'
import { defaultPlan, type Scenario } from '../src/game/content'

async function checkpoint(client: ClientMemory) {
  const scenario: Scenario = {
    seed: 351, plans: [defaultPlan(), defaultPlan()], growth: true, opening: true, adventure: true, intro: false,
  }
  const battle = new Battle(40, 2, scenario, true)
  return new CampaignSave(battle, scenario).write(client)
}

test('A backup preserves sparse maps, multiline text and delivery records', async () => {
  const towns = []
  towns[12] = {title: 'Aldric & Mara\n灰木村'}
  const client = {intel: {towns}, feed: {entries: [{kind: 'hire'}], trips: new Set(['one'])}}
  const bytes = await checkpoint(client)
  const restored = await CampaignSave.read(bytes, true)
  assert.deepEqual(restored.client, client)
})

test('External data must be a complete solo save with plain text and safe client fields', async () => {
  const data = await checkpoint({intel: {}, feed: {}})
  const raw = gunzipSync(new Uint8Array(data)).toString()
  const invalid = (text: string) => assert.rejects(CampaignSave.read(new Uint8Array(gzipSync(text)).buffer, true))
  await invalid(raw.replace(/"version":\d+/, '"version":99'))
  await invalid(raw.replace('"intro":false', '"intro":true'))
  await invalid(raw.replace('"intel"', '"<mark>"'))
  await invalid(raw.replace('"intel"', '"\\u003cmark>"'))
  const graph = JSON.parse(raw)
  graph.graph.rows[0][2].push('extra', {broken: true})
  await invalid(JSON.stringify(graph))
  await assert.rejects(CampaignSave.read(await checkpoint({intel: {project: 1}, feed: {}}), true))
  await assert.rejects(CampaignSave.read(await checkpoint({intel: {}, feed: {pending: 1}}), true))
})

test('Import limits apply before restore, including decompression and sparse list allocation', async () => {
  await assert.rejects(CampaignSave.read(new ArrayBuffer(MAX_BACKUP_BYTES + 1), true), /too large/)
  const block = new Uint8Array(1024 * 1024)
  await assert.rejects(readBackup(new ReadableStream({
    pull(controller) { controller.enqueue(block) },
  })), /Invalid campaign backup/)
  assert.throws(() => checkBackupGraph({anchors: 1, rows: [[0, 'list', ['length', 2 ** 30]]]}))
  assert.throws(() => checkBackupGraph({anchors: 1, rows: [[0, 'list', ['length', 3, '3', true]]]}))
})
