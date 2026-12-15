// The props viewers throw (throws.ts): drawn here, so they look alike and stay sharp at any size. No green in any of
// them: a stage on the web reaches OBS on a solid key colour (render.ts GREEN), and green would be keyed out.
import { tr } from './i18n'
import { PROP_IDS, type PropId } from './throwPlan'

const INK = '#5b3a33'
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`

const ART: Record<PropId, string> = {
  pillow: svg(`<path d="M14 22Q10 11 22 14Q50 22 78 14Q90 11 86 22Q79 50 86 78Q90 89 78 86Q50 79 22 86Q10 89 14 78Q21 50 14 22Z" fill="#fde6ec" stroke="${INK}" stroke-width="4"/>
    <path d="M27 31Q50 37 73 31" fill="none" stroke="#f2a9bd" stroke-width="4"/><path d="M31 70Q50 64 69 70" fill="none" stroke="#f2a9bd" stroke-width="3" opacity=".7"/>
    <ellipse cx="34" cy="44" rx="7" ry="4" fill="#fff" opacity=".8" transform="rotate(-20 34 44)"/>`),
  // crumpled notebook paper: ruled lines and a margin, bent by the crumple, so it reads as paper, not a stone
  paper: svg(`<defs><clipPath id="p"><path d="M50 11Q62 9 70 16Q82 18 86 30Q93 40 89 52Q92 66 83 74Q78 87 64 87Q54 93 43 88Q28 90 20 79Q9 70 13 56Q7 43 15 33Q17 19 31 16Q39 9 50 11Z"/></clipPath></defs>
    <path d="M50 11Q62 9 70 16Q82 18 86 30Q93 40 89 52Q92 66 83 74Q78 87 64 87Q54 93 43 88Q28 90 20 79Q9 70 13 56Q7 43 15 33Q17 19 31 16Q39 9 50 11Z" fill="#fffdf6"/>
    <g clip-path="url(#p)" fill="none" stroke-width="2.5">
      <path d="M6 30Q28 25 50 31T94 28M6 46Q28 41 50 47T94 44M6 62Q28 57 50 63T94 60M6 78Q28 73 50 79T94 76" stroke="#8fb8f2"/>
      <path d="M30 6Q26 28 32 48T28 94" stroke="#f29a9a"/>
      <path d="M40 20L48 39L37 55M63 22L56 41L69 57M48 39L56 41M37 55L52 69L67 71M52 69L47 86" stroke="#d6cdbd" stroke-width="2"/>
    </g>
    <path d="M50 11Q62 9 70 16Q82 18 86 30Q93 40 89 52Q92 66 83 74Q78 87 64 87Q54 93 43 88Q28 90 20 79Q9 70 13 56Q7 43 15 33Q17 19 31 16Q39 9 50 11Z" fill="none" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="35" cy="28" rx="8" ry="4.5" fill="#fff" opacity=".85" transform="rotate(-25 35 28)"/>`),
  ball: svg(`<defs><clipPath id="c"><circle cx="50" cy="50" r="38"/></clipPath></defs>
    <circle cx="50" cy="50" r="40" fill="#ffa64d"/>
    <g clip-path="url(#c)" fill="none" stroke-width="8"><path d="M8 40Q50 60 92 40" stroke="#fff3e0"/><path d="M10 68Q50 86 90 68" stroke="#5b8def"/></g>
    <circle cx="50" cy="50" r="40" fill="none" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="35" cy="27" rx="9" ry="5" fill="#fff" opacity=".65" transform="rotate(-25 35 27)"/>`),
  star: svg(`<path d="M50 8L61.8 35.8L91.8 38.4L69 58.2L75.9 87.6L50 72L24.1 87.6L31 58.2L8.2 38.4L38.2 35.8Z" fill="#ffd447" stroke="#6b4a1f" stroke-width="4"/>
    <circle cx="42" cy="52" r="3" fill="#6b4a1f"/><circle cx="58" cy="52" r="3" fill="#6b4a1f"/><path d="M45 60Q50 64 55 60" fill="none" stroke="#6b4a1f" stroke-width="2.5"/>
    <ellipse cx="36" cy="40" rx="5" ry="3" fill="#fff" opacity=".7" transform="rotate(-30 36 40)"/>`),
  heart: svg(`<path d="M50 86C20 66 8 50 10 34C12 18 30 10 42 20C46 23 48 26 50 30C52 26 54 23 58 20C70 10 88 18 90 34C92 50 80 66 50 86Z" fill="#ff6b8b" stroke="#6b2a3a" stroke-width="4"/>
    <ellipse cx="28" cy="32" rx="7" ry="4.5" fill="#fff" opacity=".7" transform="rotate(-35 28 32)"/>`),
}

/** how hard a hit is: the move's strength (actors.ts act) */
export const WEIGHT: Record<PropId, number> = { pillow: 0.65, paper: 0.45, ball: 0.85, star: 0.55, heart: 0.5 }
export const propName = (id: PropId) => ({ pillow: tr('枕头'), paper: tr('纸团'), ball: tr('软球'), star: tr('星星'), heart: tr('爱心') })[id]
export const propUrl = (id: PropId) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ART[id])

let images: Map<PropId, HTMLImageElement> | null = null
/** the props as images (made once): drawn as soon as each has loaded */
export function propImages(): ReadonlyMap<PropId, HTMLImageElement> {
  if (!images) images = new Map(PROP_IDS.map((id) => { const image = new Image(); image.src = propUrl(id); return [id, image] }))
  return images
}
/** those that have loaded (one still loading, or broken, can't be drawn) */
export const loadedProps = () => new Map([...propImages()].filter(([, image]) => image.complete && image.naturalWidth > 0))
/** the same, once all have loaded (a video's frames can't wait for one) */
export async function propImagesReady() {
  const all = propImages()
  await Promise.all([...all.values()].map((image) => image.decode().catch(() => {})))
  return all
}
