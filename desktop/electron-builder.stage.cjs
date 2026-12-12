// LivLiv Stage's packaging (npm run stage:mac, stage:win, stage:pack): electron-builder.stage.yml holds all of it. This
// adds one switch. Given a Developer ID certificate, the Mac app is signed with it under the hardened runtime
// (build/stage/entitlements.mac.plist) and notarised by Apple, so macOS opens it the first time like any other app, and
// the dmg window leaves out its how-to-open note. Without one, nothing changes: ad hoc, as the yml says.
// All of it comes from the environment, never from the repository:
//   the certificate   LIVLIV_MAC_CERT: the exported .p12 (a path, or its base64) with LIVLIV_MAC_CERT_PASSWORD; or
//                     LIVLIV_MAC_IDENTITY: one already in this Mac's keychain, by its name ("LivLiv … (TEAMID)", with or
//                     without "Developer ID Application:" before it)
//   notarisation      Apple's own variables, which electron-builder reads itself: APPLE_API_KEY (the .p8's path) +
//                     APPLE_API_KEY_ID + APPLE_API_ISSUER (an App Store Connect API key); or APPLE_ID +
//                     APPLE_APP_SPECIFIC_PASSWORD + APPLE_TEAM_ID; or APPLE_KEYCHAIN_PROFILE (xcrun notarytool
//                     store-credentials)
// A certificate without notarisation stops the build: macOS blocks an app Apple hasn't checked all the same. The
// certificate has names of its own, not electron-builder's CSC_LINK, which the Windows build would sign with too
// (Windows 1.0 is unsigned). Set them for npm run stage:mac only.

/** what to build with, for these environment variables */
function stageConfig(env) {
  const cert = env.LIVLIV_MAC_CERT, identity = env.LIVLIV_MAC_IDENTITY
  // unsigned: Apple's variables, if set for something else, must not send an ad-hoc app to be notarised
  if (!cert && !identity) return { extends: './electron-builder.stage.yml', mac: { notarize: false } }
  const notarised = (env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER)
    || (env.APPLE_ID && env.APPLE_APP_SPECIFIC_PASSWORD && env.APPLE_TEAM_ID) || env.APPLE_KEYCHAIN_PROFILE
  if (!notarised) {
    throw new Error('A Mac certificate is set (LIVLIV_MAC_CERT or LIVLIV_MAC_IDENTITY) but notarisation is not: set APPLE_API_KEY, '
      + 'APPLE_API_KEY_ID and APPLE_API_ISSUER (or APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD and APPLE_TEAM_ID, or APPLE_KEYCHAIN_PROFILE)')
  }
  return {
    extends: './electron-builder.stage.yml',
    // a certificate electron-builder can't find stops the build: by itself it would warn and leave the app unsigned
    forceCodeSigning: true,
    mac: {
      // any Developer ID Application certificate in the .p12, or the keychain item named (electron-builder wants the name
      // without its type in front)
      identity: identity?.replace(/^\s*Developer ID Application:\s*/, '') || 'Developer ID Application',
      ...(cert ? { cscLink: cert, cscKeyPassword: env.LIVLIV_MAC_CERT_PASSWORD ?? '' } : {}),
      hardenedRuntime: true,
      entitlements: 'build/stage/entitlements.mac.plist',
      entitlementsInherit: 'build/stage/entitlements.mac.plist',
      notarize: true,
    },
    // the same window without "Not signed yet: … Open Anyway" (dmg-background.html#signed)
    dmg: { background: 'build/stage/background-signed.png' },
  }
}

module.exports = () => stageConfig(process.env)
module.exports.stageConfig = stageConfig
