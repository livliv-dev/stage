// electron-builder.stage.cjs: the Mac app is signed and notarised only when a certificate is given, never with
// half of what it needs, and the unsigned build stays exactly what electron-builder.stage.yml says.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { test } from 'node:test'

const desktop = join(__dirname, '..', '..')
const { stageConfig } = createRequire(__filename)(join(desktop, 'electron-builder.stage.cjs')) as { stageConfig: (env: Record<string, string>) => Record<string, any> }
const API = { APPLE_API_KEY: '/keys/AuthKey.p8', APPLE_API_KEY_ID: 'KEYID', APPLE_API_ISSUER: 'issuer' }

test('no certificate: the yml as it is, and never sent to be notarised', () => {
  assert.deepEqual(stageConfig({}), { extends: './electron-builder.stage.yml', mac: { notarize: false } })
  assert.deepEqual(stageConfig({ ...API, CSC_LINK: '/elsewhere.p12' }), { extends: './electron-builder.stage.yml', mac: { notarize: false } },
    'Apple\'s variables or electron-builder\'s CSC_LINK set for something else turn nothing on')
})

test('a certificate: signed under the hardened runtime, with camera and microphone, and notarised', () => {
  const c = stageConfig({ ...API, LIVLIV_MAC_CERT: '/certs/developer-id.p12', LIVLIV_MAC_CERT_PASSWORD: 'pw' })
  assert.equal(c.extends, './electron-builder.stage.yml')
  assert.equal(c.mac.identity, 'Developer ID Application')
  assert.equal(c.mac.cscLink, '/certs/developer-id.p12')
  assert.equal(c.mac.cscKeyPassword, 'pw')
  assert.equal(c.mac.hardenedRuntime, true)
  assert.equal(c.mac.notarize, true)
  assert.equal(c.forceCodeSigning, true, 'a certificate it can\'t find fails the build, not an unsigned app')
  for (const file of [c.mac.entitlements, c.mac.entitlementsInherit, c.dmg.background, c.dmg.background.replace('.png', '@2x.png')]) {
    assert.ok(existsSync(join(desktop, file)), file)
  }
  const keychain = stageConfig({ APPLE_KEYCHAIN_PROFILE: 'livliv', LIVLIV_MAC_IDENTITY: 'Developer ID Application: LivLiv (TEAM123456)' })
  assert.equal(keychain.mac.identity, 'LivLiv (TEAM123456)', 'named as Keychain Access shows it, the type taken off for electron-builder')
  assert.equal(stageConfig({ APPLE_KEYCHAIN_PROFILE: 'livliv', LIVLIV_MAC_IDENTITY: 'LivLiv (TEAM123456)' }).mac.identity, 'LivLiv (TEAM123456)')
  assert.equal(keychain.mac.cscLink, undefined, 'one already in the keychain: no .p12')
  assert.equal(stageConfig({ APPLE_ID: 'a@b.c', APPLE_APP_SPECIFIC_PASSWORD: 'x', APPLE_TEAM_ID: 'T', LIVLIV_MAC_IDENTITY: 'Developer ID Application' }).mac.notarize, true)
})

test('a certificate without notarisation stops the build', () => {
  assert.throws(() => stageConfig({ LIVLIV_MAC_CERT: '/certs/developer-id.p12' }), /notarisation/)
  assert.throws(() => stageConfig({ LIVLIV_MAC_IDENTITY: 'Developer ID Application', APPLE_API_KEY: '/keys/AuthKey.p8' }), /notarisation/,
    'an API key needs its id and issuer too')
})
