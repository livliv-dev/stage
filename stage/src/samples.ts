// The sample characters that come with LivLiv Stage: LivLiv's featured characters, kept in public/characters/<id>/
// (the maintainers update them) and listed in characters.json, so they work with no account and no connection. Scenes
// saved earlier point at the LivLiv API's copy (/models/<id>/); a sample's is read from here instead.
import list from './characters.json'
import { getLocale } from './i18n'

/** a character's words in one language: its tooltip, who it is, how it talks, and lines in its voice */
type Words = { tagline: string; persona: string; style: string; lines: string[] }
/** refined: the refined (精修) version of a character (Nana has both); onSite: livliv.ai has it, so it can speak in its
 *  LivLiv voice; persona, style, lines: who it is and how it talks, as its card on livliv.ai says (Chinese), with en
 *  and ja the same in English and Japanese */
export type Sample = Words & { id: string; name: string; tags: string[]; refined: boolean; onSite: boolean; en?: Words; ja?: Words }
export const SAMPLES: Sample[] = list

/** the tags in English and Japanese, so a search in the interface's language finds them (偶像, idol, アイドル) */
const TAGS: Record<string, { en: string; ja: string }> = {
  VTuber: { en: 'VTuber', ja: 'VTuber' }, 现代: { en: 'modern', ja: '現代' }, 日系: { en: 'anime style', ja: 'アニメ風' },
  绘本: { en: 'picture book', ja: '絵本風' }, 美式卡通: { en: 'American cartoon', ja: 'アメリカンカートゥーン' },
  少女: { en: 'girl', ja: '少女' }, 少年: { en: 'boy', ja: '少年' }, 街头: { en: 'street', ja: 'ストリート' },
  长发: { en: 'long hair', ja: 'ロングヘア' }, 短发: { en: 'short hair', ja: 'ショートヘア' }, 学院: { en: 'school', ja: '学園' },
}
const language = () => { const l = getLocale(); return l.startsWith('ja') ? 'ja' : l.startsWith('en') ? 'en' : null }
/** a sample's words in the interface's language: English or Japanese where it has them, else its own */
export const wordsOf = (s: Sample): Words => { const l = language(); return (l && s[l]) || s }
/** its tags in the interface's language */
export const tagsOf = (s: Sample) => { const l = language(); return l ? s.tags.map((t) => TAGS[t]?.[l] ?? t) : s.tags }

/** what a character takes from a card: the prompt's parts (brain.ts prompt), and its gender for picking a voice */
export type Card = { persona: string; style: string; examples: string[]; tagline: string; cardName: string; gender?: 'f' | 'm' }
export const cardOf = (s: Sample): Card => {
  const w = wordsOf(s)
  return { persona: w.persona, style: w.style, examples: w.lines, tagline: w.tagline, cardName: s.name,
    gender: s.tags.includes('少女') ? 'f' : s.tags.includes('少年') ? 'm' : undefined }
}
/** the sample a model address is, if it is one */
export const sampleAt = (url: string) => SAMPLES.find((s) => s.id === url.match(/characters\/([^/]+)\/$/)?.[1])

export const sampleUrl = (id: string) => `${import.meta.env.BASE_URL}characters/${id}/`

/** a model address, the LivLiv API's copy of a sample turned into the one here */
export function local(url: string) {
  const id = url.match(/^\/models\/([^/]+)\/$/)?.[1]
  return id && SAMPLES.some((s) => s.id === id) ? sampleUrl(id) : url
}
