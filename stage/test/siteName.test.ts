// The site build names itself by its own address: LivLiv Enterprise at enterprise.*, livliv.ai elsewhere, each
// linking to its own origin (src/siteName.ts; host.ts SITE, on the site build only).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { siteAt } from '../src/siteName'

test('enterprise.* is LivLiv Enterprise at its own origin; livliv.ai and any other host stay livliv.ai at theirs', () => {
  const at = (origin: string) => siteAt({ hostname: new URL(origin).hostname, origin })
  assert.deepEqual(at('https://enterprise.livliv.ai'), { name: 'LivLiv Enterprise', url: 'https://enterprise.livliv.ai' })
  assert.deepEqual(at('https://livliv.ai'), { name: 'livliv.ai', url: 'https://livliv.ai' })
  assert.deepEqual(at('https://www.livliv.ai'), { name: 'livliv.ai', url: 'https://www.livliv.ai' })
  assert.deepEqual(at('http://127.0.0.1:5173'), { name: 'livliv.ai', url: 'http://127.0.0.1:5173' })
  assert.equal(at('https://notenterprise.example.test').name, 'livliv.ai', 'only a host that starts with enterprise.')
})
