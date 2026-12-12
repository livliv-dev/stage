// The Stage editor asks before it goes while something would be lost: a recording, a video being made, a live session
// (stage/src/leaving.ts, its beforeunload). Electron then keeps the window as it is (closing, quitting or reloading)
// unless main lets the page go (will-prevent-unload): mainWindow.ts asks this question, in the system's language as
// the shell's other questions are. Plain Node: mainWindow.ts gives it the locale.

const TEXT = {
  'zh-Hans': { message: '正在录制、做视频或直播，要离开吗？', detail: '离开后它们会停下，还没保存的视频会丢失。', leave: '离开', stay: '留下' },
  'zh-Hant': { message: '正在錄製、製作影片或直播，要離開嗎？', detail: '離開後它們會停下，還沒儲存的影片會遺失。', leave: '離開', stay: '留下' },
  en: { message: 'Leave while recording, making a video or live?', detail: 'If you leave, it stops, and a video that isn\'t saved yet is lost.', leave: 'Leave', stay: 'Stay' },
  ja: { message: '録画、動画の作成、または配信の途中です。離れますか？', detail: '離れると止まり、まだ保存していない動画は失われます。', leave: '離れる', stay: 'とどまる' },
}

/** the question in the system's language (app.getLocale()): Chinese, Japanese, or else English */
export function leaveText(locale: string) {
  const l = locale.toLowerCase()
  return l.startsWith('zh') ? (/hant|tw|hk|mo/.test(l) ? TEXT['zh-Hant'] : TEXT['zh-Hans']) : l.startsWith('ja') ? TEXT.ja : TEXT.en
}
