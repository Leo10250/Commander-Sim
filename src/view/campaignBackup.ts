import { errorText, inspectBackup, type Backup, type CampaignSession } from '../campaignSession'
import { say, t } from '../i18n'
import { progress, stamp } from './campaignMenu'
import { icon } from './icons'
import './campaignBackup.css'

export function campaignBackup(saves: CampaignSession, imported: () => void) {
  const dialog = document.createElement('dialog')
  dialog.id = 'campaign-backup'
  dialog.className = 'ui-sheet'
  dialog.setAttribute('aria-labelledby', 'backup-title')
  const current = saves.info
  const local = current
    ? `<strong>${progress(current)}</strong><small>${say('Last saved', '上次保存')} · ${stamp(current)}</small>`
    : say('No local save yet', '本机暂无存档')
  const confirm = current ? say('Replace save', '确认覆盖') : say('Import save', '确认导入')
  dialog.innerHTML = `<header><h2 id="backup-title">${say('Local save', '本机存档')}</h2>
    <button type="button" class="ui-button" aria-label="${t('close')}">${icon('x')}</button></header>
    <section>
      <div class="backup-current ui-card">${local}</div>
      <p>${say('Solo progress stays in this browser or app. Export a backup before switching devices or clearing site data.',
        '单人进度仅保存在当前浏览器或应用中。换设备或清理网站数据前，请先导出备份。')}</p>
      <div role="status" aria-atomic="true"></div>
      <div class="backup-controls ui-group">
        <a class="ui-button" hidden>${say('Export backup', '导出备份')}</a>
        <button type="button" class="ui-button" data-backup="choose">${say('Import backup', '导入备份')}</button>
      </div>
      <div class="backup-controls ui-group" hidden>
        <button type="button" class="ui-button" data-backup="cancel">${t('cancel')}</button>
        <button type="button" class="ui-button primary" data-backup="confirm">${confirm}</button>
      </div>
      <input type="file" hidden>
    </section>`
  const close = dialog.querySelector('button')!
  const file = dialog.querySelector('input')!
  const link = dialog.querySelector('a')!
  const status = dialog.querySelector<HTMLElement>('[role=status]')!
  const [controls, question] = dialog.querySelectorAll<HTMLElement>('.backup-controls')
  const [choose, cancel, commit] = dialog.querySelectorAll<HTMLButtonElement>('[data-backup]')
  let pending: Backup | undefined

  function reset(problem = '') {
    pending = undefined
    status.textContent = problem
    question.hidden = true
    controls.hidden = false
    choose.disabled = false
    choose.focus()
  }

  // Prepare the link ahead of the tap, preserving Safari's user activation.
  async function prepareDownload() {
    try {
      const saved = await saves.backup()
      if (!saved || !dialog.open) return
      link.href = URL.createObjectURL(new Blob([saved.data], { type: 'application/gzip' }))
      link.download = 'commander-sim-' + new Date(saved.info.savedAt).toISOString().slice(0, 19).replaceAll(':', '-') + '.gz'
      link.hidden = false
    } catch (error) {
      if (!pending && !choose.disabled) status.textContent = errorText(error)
    }
  }

  close.onclick = () => dialog.close()
  dialog.onkeydown = e => e.stopPropagation()
  dialog.oncancel = e => { if (close.disabled) e.preventDefault() }
  dialog.onclose = () => {
    if (link.href) URL.revokeObjectURL(link.href)
    dialog.remove()
    document.querySelector<HTMLButtonElement>('[data-act=localSave]')?.focus({ preventScroll: true })
  }
  choose.onclick = () => file.click()
  file.onchange = async () => {
    const selected = file.files?.[0]
    if (!selected) return
    file.value = ''
    choose.disabled = true
    status.textContent = say('Checking backup…', '正在检查备份…')
    try {
      const checked = await inspectBackup(selected)
      if (!dialog.open) return
      pending = checked
      const prompt = current
        ? say('Replace your local save with this backup?', '用这份备份覆盖本机存档？')
        : say('Import this backup?', '将这份备份导入本机？')
      status.innerHTML = `<strong>${progress(checked.info)}</strong>${prompt}`
      controls.hidden = true
      question.hidden = false
      cancel.focus()
    } catch {
      if (dialog.open) reset(say('Invalid or incompatible backup. Nothing changed.', '备份损坏或版本不兼容，未更改本机存档。'))
    }
  }
  cancel.onclick = () => reset()
  commit.onclick = async () => {
    if (!pending) return
    close.disabled = cancel.disabled = commit.disabled = true
    try {
      await saves.importBackup(pending)
      dialog.close()
      imported()
    } catch (error) {
      close.disabled = cancel.disabled = commit.disabled = false
      reset(errorText(error))
    }
  }
  document.querySelector('#app')!.append(dialog)
  dialog.showModal()
  if (current) void prepareDownload()
  else if (saves.problem) status.textContent = saves.problem
}
