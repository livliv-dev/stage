// The third-party notices a build ships (licenses/THIRD-PARTY-NOTICES.txt, linked from Settings → 通用 → 关于): every
// package the bundle took code, styles or fonts from, found by the modules the build loaded (vite.config.ts), each with
// its version, its licence, where its source is and the licence text as the package ships it (never written here).
// MediaPipe's files copied from public/ are named with it. A package that ships no licence text is refused, unless its
// licence is Apache-2.0: that text comes once, at the end, from this repository's own LICENSE.
// Test: test/thirdParty.test.ts.
import { existsSync, readdirSync, readFileSync } from 'node:fs'

export type ThirdParty = { name: string; version: string; license: string; source: string; texts: { file: string; text: string }[] }

const TEXT_FILE = /^(licen[cs]e|copying|notice)(\.(md|txt))?$/i

/** the folder of the node_modules package a module of the build belongs to (null: not in node_modules) */
export function packageDir(id: string): string | null {
  const path = id.replace(/^\0/, '').split('?')[0].replace(/\\/g, '/')
  const at = path.lastIndexOf('/node_modules/')
  if (at < 0) return null
  const rest = path.slice(at + '/node_modules/'.length).split('/')
  const name = rest[0]?.startsWith('@') ? rest.slice(0, 2).join('/') : rest[0]
  return name ? path.slice(0, at + '/node_modules/'.length) + name : null
}

/** where a package's source is, by its package.json: its repository, else its homepage */
function sourceOf(pkg: { repository?: string | { url?: string }; homepage?: string }) {
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  if (repo) return repo.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/^github:/, 'https://github.com/').replace(/\.git$/, '')
  return pkg.homepage ?? ''
}

/** the packages of these module ids, each once, by name */
export function thirdParties(ids: Iterable<string>): ThirdParty[] {
  const found = new Map<string, ThirdParty>()
  for (const id of ids) {
    const dir = packageDir(id)
    if (!dir || !existsSync(`${dir}/package.json`)) continue
    const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'))
    if (found.has(pkg.name)) continue
    const texts = readdirSync(dir).filter((file) => TEXT_FILE.test(file)).sort().map((file) => ({ file, text: readFileSync(`${dir}/${file}`, 'utf8') }))
    found.set(pkg.name, { name: pkg.name, version: pkg.version, license: typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? '', source: sourceOf(pkg), texts })
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** what a package's entry says besides its licence: files of it the app ships outside the bundle, and where the source
 *  of a package under the MPL can be had (the MPL asks for that) */
function more(p: ThirdParty, product: string): string[] {
  if (p.name === '@mediapipe/tasks-vision') return ['Also in this app, from MediaPipe under the same licence: mediapipe/wasm/ (this package\'s WebAssembly files) and mediapipe/face_landmarker.task (MediaPipe\'s face landmarker model).']
  if (p.license.startsWith('MPL')) return [`The source code of this version is in its npm package (https://www.npmjs.com/package/${p.name}/v/${p.version}, with its src/ folder) and at ${p.source}. ${product} bundles it as published: minified, not modified.`]
  return []
}

const RULE = '='.repeat(80)

/** the notices file: apache is the Apache License 2.0 text, for the packages under it that ship none */
export function noticesText(parties: ThirdParty[], o: { product: string; version: string; apache: string }): string {
  const bare = parties.filter((p) => !p.texts.length)
  const unknown = bare.filter((p) => p.license !== 'Apache-2.0')
  if (unknown.length) throw new Error(`No licence text in ${unknown.map((p) => `${p.name} (${p.license || 'no licence named'})`).join(', ')}: add it before shipping the build`)
  const head = [
    `Third-party notices for ${o.product} ${o.version}`,
    '',
    `${o.product} is under the Apache License 2.0. It includes the software below, each under its own licence: the`,
    'package, its version, its licence and where its source is, then the licence text as the package ships it.',
    'Project AIRI\'s core, built in, and what it includes: airi-LICENSE.txt and airi-DEPENDENCY-NOTICES.txt beside this file.',
    'The featured characters are not covered here: they have their own terms (characters/LICENSE.md).',
  ]
  const entries = parties.map((p) => [
    RULE,
    `${p.name} ${p.version}`,
    `Licence: ${p.license}`,
    ...(p.source ? [`Source: ${p.source}`] : []),
    ...more(p, o.product),
    ...(p.texts.length ? p.texts.flatMap((t) => ['', `--- ${t.file} ---`, t.text.trimEnd()]) : ['This package ships no licence file: the Apache License 2.0 text is at the end of this file.']),
  ].join('\n'))
  const tail = bare.length ? [RULE, 'Apache License 2.0, for the packages above that name it and ship no text of their own', '', o.apache.trimEnd()] : []
  return [head.join('\n'), ...entries, ...(tail.length ? [tail.join('\n')] : [])].join('\n\n') + '\n'
}
