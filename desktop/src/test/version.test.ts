// The version trap. LivLiv Stage's version is written in three places: stage/package.json (About shows it), its lock
// file, and electron-builder.stage.yml's extraMetadata.version, which the builder writes into the packaged app's
// package.json in place of this folder's own (the site shell's 0.1.0) and which app.getVersion() then reports. The
// preview.2 bump missed the yml line, because it ends in a comment. The daily update check (updates.ts) compares
// GitHub's latest tag with that version: a packaged app whose yml was missed would tell its users about the release
// they already have, every day. These pin both halves: the three places agree, and the comparison orders versions as
// semver does.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { isNewer, parseVersion } from '../updates'

const repo = join(__dirname, '..', '..', '..')
const read = (path: string) => readFileSync(join(repo, path), 'utf8')

/** extraMetadata.version in the builder's yml, whatever follows it on the line (a comment, quotes) */
function builderVersion(yml: string): string | null {
  const block = /^extraMetadata:\n((?:[ \t]+.*\n|\s*\n)*)/m.exec(yml)?.[1] ?? ''
  return /^ {2}version:[ \t]*["']?([^"'\s#]+)["']?[ \t]*(?:#.*)?$/m.exec(block)?.[1] ?? null
}

test('the yml line is read whatever follows it', () => {
  assert.equal(builderVersion('extraMetadata:\n  name: x\n  version: 1.0.0  # the same as stage/package.json\nfiles: []\n'), '1.0.0')
  assert.equal(builderVersion('extraMetadata:\n  version: "1.0.1"\n'), '1.0.1')
  assert.equal(builderVersion('extraMetadata:\n  name: x\nversion: 9.9.9\n'), null, 'a version outside extraMetadata is not the app\'s')
  assert.equal(builderVersion('appId: x\n'), null)
})

test('the packaged app\'s version is the stage\'s, in all three places', () => {
  const stage = JSON.parse(read('stage/package.json')).version as string
  const lock = JSON.parse(read('stage/package-lock.json'))
  assert.ok(parseVersion(stage), `stage/package.json's version is one the update check can read: ${stage}`)
  assert.equal(lock.version, stage, 'stage/package-lock.json')
  assert.equal(lock.packages[''].version, stage, 'stage/package-lock.json packages[""]')
  assert.equal(builderVersion(read('desktop/electron-builder.stage.yml')), stage,
    'electron-builder.stage.yml extraMetadata.version: without it the app would report desktop/package.json\'s version')
})

test('a release is newer only by semver\'s order', () => {
  assert.equal(isNewer('v1.0.0', '1.0.0-preview.2'), true, 'a preview is told about its release')
  assert.equal(isNewer('v1.0.0-preview.2', '1.0.0'), false, 'never back to a preview')
  assert.equal(isNewer('v1.0.0', '1.0.0'), false, 'the tag\'s v is not a difference')
  assert.equal(isNewer('v1.0.1', '1.0.0'), true)
  assert.equal(isNewer('v0.5.0', '1.0.0'), false)
  assert.equal(isNewer('v1.10.0', '1.9.0'), true, 'numbers, not text')
  assert.equal(isNewer('v1.0.0-preview.10', '1.0.0-preview.2'), true, 'preview.10 after preview.2')
  assert.equal(isNewer('v1.0.0-rc.1', '1.0.0-preview.2'), true, 'pre-release names in text order')
  assert.equal(isNewer('v1.0.0-preview.2', '1.0.0-preview'), true, 'more parts after the same ones')
  assert.equal(isNewer('v2.0.0+build.5', '1.0.0'), true, 'build metadata is ignored')
  for (const [release, current] of [['latest', '1.0.0'], ['v1.0', '0.5.0'], ['v1.0.1', ''], ['v1.0.1', '0.1.0.0']])
    assert.equal(isNewer(release, current), false, `unreadable: ${release} / ${current}`)
})
