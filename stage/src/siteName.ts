// The site Stage is part of, by where its site build is served (host.ts SITE). Pure: test/siteName.test.ts.

/** livliv.ai and LivLiv Enterprise (enterprise.livliv.ai) serve the same site build: each is named, and linked to,
 *  as itself, by the page's own address (never anything the page is sent) */
export const siteAt = (page: { hostname: string; origin: string }) =>
  ({ name: page.hostname.startsWith('enterprise.') ? 'LivLiv Enterprise' : 'livliv.ai', url: page.origin })
