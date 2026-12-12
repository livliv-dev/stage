import { registerHooks } from 'node:module'
registerHooks({
  resolve(spec, context, next) {
    // JSON the app imports as Vite does, with no import attribute (src/samples.ts: characters.json)
    if (spec.startsWith('.') && spec.endsWith('.json')) { const r = next(spec, context); return { ...r, importAttributes: { ...context.importAttributes, type: 'json' } } }
    try { return next(spec, context) }
    catch (error) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]s$/.test(spec)) return next(`${spec}.ts`, context)
      throw error
    }
  },
})
