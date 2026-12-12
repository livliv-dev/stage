// The third-party notices a build ships (scripts/thirdParty.ts, emitted by vite.config.ts): each package the bundle
// loaded, once, with its licence text as the package ships it; MediaPipe's files from public/ named with it and the
// Apache text it doesn't ship; where mediabunny's source (MPL-2.0) can be had; a package with no text refused.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { noticesText, packageDir, thirdParties } from '../scripts/thirdParty'

const modules = fileURLToPath(new URL('../node_modules/', import.meta.url))
const apache = readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8')
// modules as the build names them: plain paths, a virtual proxy (\0 …?query), the app's own (not a package)
const ids = ['react/index.js', 'react-dom/client.js', 'react/jsx-runtime.js', 'three/build/three.module.js', '@pixiv/three-vrm/lib/three-vrm.module.js', 'fflate/esm/browser.js', 'lucide-react/dist/esm/lucide-react.js', '@mediapipe/tasks-vision/vision_bundle.mjs', 'mediabunny/dist/modules/src/index.js', '@fontsource-variable/inter/wght.css']
  .map((path) => modules + path).concat(['\0' + modules + 'scheduler/index.js?commonjs-proxy', fileURLToPath(new URL('../src/main.tsx', import.meta.url))])
const text = noticesText(thirdParties(ids), { product: 'LivLiv Stage', version: '1.0.0', apache })
const entry = (name: string) => text.split('='.repeat(80)).find((part) => part.trimStart().startsWith(name + ' ')) ?? ''
const licence = (name: string, file = 'LICENSE') => readFileSync(`${modules}${name}/${file}`, 'utf8').trimEnd()

test('a module belongs to the package whose folder it is in, scoped or not; the app\'s own to none', () => {
  assert.equal(packageDir('/a/node_modules/three/build/three.module.js'), '/a/node_modules/three')
  assert.equal(packageDir('\0/a/node_modules/@pixiv/three-vrm/lib/x.js?commonjs-proxy'), '/a/node_modules/@pixiv/three-vrm')
  assert.equal(packageDir('C:\\a\\node_modules\\react\\index.js'), 'C:/a/node_modules/react')
  assert.equal(packageDir('/a/stage/src/main.tsx'), null)
})

test('each package the bundle loaded is named once, with its version, licence, source and its own licence text', () => {
  for (const [name, spdx] of [['react', 'MIT'], ['react-dom', 'MIT'], ['scheduler', 'MIT'], ['three', 'MIT'], ['@pixiv/three-vrm', 'MIT'], ['fflate', 'MIT'], ['lucide-react', 'ISC'], ['@mediapipe/tasks-vision', 'Apache-2.0'], ['mediabunny', 'MPL-2.0'], ['@fontsource-variable/inter', 'OFL-1.1']]) {
    const part = entry(name), version = JSON.parse(readFileSync(`${modules}${name}/package.json`, 'utf8')).version
    assert.ok(part.startsWith(`\n${name} ${version}\nLicence: ${spdx}\nSource: `), `${name}: ${part.slice(0, 120)}`)
    if (name !== '@mediapipe/tasks-vision') assert.ok(part.includes(licence(name)), `${name}: its LICENSE as shipped`)
  }
  assert.equal(text.split('\nreact 19').length, 2, 'react once, however many of its modules')
  assert.ok(!text.includes('main.tsx'))
})

test('MediaPipe: its files from public/ with it, and the Apache text it ships none of, once at the end', () => {
  assert.match(entry('@mediapipe/tasks-vision'), /mediapipe\/wasm\/.*mediapipe\/face_landmarker\.task/)
  assert.match(entry('@mediapipe/tasks-vision'), /ships no licence file: the Apache License 2\.0 text is at the end/)
  assert.ok(text.trimEnd().endsWith(apache.trimEnd()))
  assert.equal(text.split('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION').length, 2)
})

test('mediabunny (MPL-2.0): where the source of this very version can be had', () => {
  assert.match(entry('mediabunny'), /npmjs\.com\/package\/mediabunny\/v\/1\.61\.5.*src\/.*github\.com\/Vanilagy\/mediabunny/)
  assert.ok(entry('mediabunny').includes('Mozilla Public License Version 2.0'))
})

test('a package with no licence text of its own, other than Apache-2.0, stops the build', () => {
  assert.throws(() => noticesText([{ name: 'quiet', version: '1.0.0', license: 'MIT', source: '', texts: [] }], { product: 'LivLiv Stage', version: '1.0.0', apache }), /No licence text in quiet \(MIT\)/)
})
