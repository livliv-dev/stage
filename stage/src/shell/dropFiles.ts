// Smart window-level drag-and-drop onto the stage: projects (.livstage), character models (.vrm / .livliv / .zip),
// SillyTavern/AIRI character cards (.png / .json), and stage images.
import { unpackFiles } from '../archive'
import { pictureFile } from '../assets'
import { playDemo } from '../brain'
import { CARD_BYTES, readCharacterCard, type CardPersona } from '../characterCard'
import { talk } from '../conversation'
import { tr } from '../i18n'
import { fromFiles, UNSAVED } from '../library'
import { openProject } from '../project'
import { cancel as pttCancel } from '../ptt'
import { bubbleFor, newCharacter, participants, store, uid } from '../scene'
import { classifyDrop, type DropKind } from './dropKind'
export { classifyDrop, type DropKind }

function applyCardToStage(card: CardPersona): string {
  const scene = store.get(), selected = store.selected()
  const ai = participants(scene).filter((c) => c.lines === 'ai' && !c.remote)
  const target = ai.find((c) => c.id === selected) ?? ai[0]
  if (!target) throw new Error(tr('请先放一个 AI 角色再拖入角色卡'))
  store.patch(target.id, {
    name: card.name, cardName: card.name, persona: card.persona, style: card.style ?? '',
    examples: card.examples.length ? card.examples : undefined, greeting: card.greeting, tagline: undefined,
  })
  store.select(target.id)
  return tr('已导入角色卡「{0}」', card.name)
}

async function openProjectFile(file: File): Promise<string> {
  const { project, missing, dropped } = await openProject(file)
  pttCancel(); talk.detach(); playDemo(false); store.replaceProject(project)
  const notes = [missing ? tr('{0} 个角色要重新导入', missing) : '', dropped ? tr('{0} 张图片的地址不受支持，已跳过', dropped) : ''].filter(Boolean)
  return notes.length ? notes.join(' ') : tr('已打开项目「{0}」', file.name.replace(/\.[^.]+$/, ''))
}

async function addModelFile(file: File): Promise<string> {
  const pick = await fromFiles([file])
  const c = newCharacter(store.get(), pick.name, pick.model, pick.persona, undefined, pick.card)
  store.addCharacter(c, bubbleFor(c))
  store.select(c.id)
  return pick.unsaved ? tr(UNSAVED) : tr('已添加角色「{0}」', c.name)
}

async function addImageFile(file: File): Promise<string> {
  const scene = store.get()
  const picture = await pictureFile(file)
  const w = Math.min(picture.w, scene.width * 0.4), h = (w * picture.h) / picture.w
  store.addImage(scene.id, {
    id: uid(), kind: 'image', asset: picture.key, url: picture.url, name: file.name,
    x: Math.round((scene.width - w) / 2), y: Math.round((scene.height - h) / 2), w: Math.round(w), h: Math.round(h),
  })
  return tr('已添加图片「{0}」', file.name)
}

/** Handles one or more files dropped onto the editor window; returns a brief confirmation message. */
export async function handleStageDrop(files: File[]): Promise<string> {
  const file = files[0]
  if (!file) return ''
  const kind = classifyDrop(file)
  if (kind === 'project') return openProjectFile(file)
  if (kind === 'model') return addModelFile(file)
  if (kind === 'zip') {
    const entries = await unpackFiles(file).catch(() => null)
    if (entries?.has('project.json')) return openProjectFile(file)
    return addModelFile(file)
  }
  if (kind === 'json') {
    if (file.size <= CARD_BYTES) {
      const read = readCharacterCard(new Uint8Array(await file.arrayBuffer()))
      if (read.ok) return applyCardToStage(read.card)
    }
    return openProjectFile(file)
  }
  if (kind === 'image') {
    if (/\.png$/i.test(file.name) && file.size <= CARD_BYTES) {
      const read = readCharacterCard(new Uint8Array(await file.arrayBuffer()))
      if (read.ok) return applyCardToStage(read.card)
    }
    return addImageFile(file)
  }
  throw new Error(tr('不支持拖入这个文件类型'))
}
