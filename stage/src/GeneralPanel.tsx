import { PRODUCT } from './core/product'
import { Download, ExternalLink } from 'lucide-react'
import { NetworkPanel } from './NetworkPanel'
import { StageApiPanel } from './StageApiPanel'
import { features } from './core/platform'
import { useScene, participants } from './scene'
import { talk } from './conversation'
import { NeuroPanel } from './NeuroPanel'
import { QUALITIES, setQuality, useQuality, type Quality } from './quality'
import { LANGUAGES, setLocale, tr, useLocale, type Locale } from './i18n'
import { ResetPreferences } from './ResetPreferences'
import { appUpdate, useAppUpdate } from './appUpdate'
import { SITE } from './host'

/** stage/package.json's version, set by vite.config.ts */
declare const __STAGE_VERSION__: string
const REPO = 'https://github.com/livliv-dev/vtuber-stage'
const RELEASES = 'https://github.com/livliv-dev/vtuber-stage/releases/latest'

/** onDesktop: livliv.ai/stage's note on the desktop app (DesktopNotice.tsx), opened from Desktop More / About */
export function GeneralPanel({ onDesktop, onResetLayout }: { onDesktop?: () => void; onResetLayout: () => void }) {
  const locale = useLocale(), quality = useQuality(), { scene } = useScene(), update = useAppUpdate()
  return <div className="general-panel">
    <section className="general-preferences">
      <label className="general-language"><span>{tr("界面语言")}</span><select className="language-select" value={locale} onChange={(event) => setLocale(event.target.value as Locale)}>{LANGUAGES.map((language) => <option key={language.id} value={language.id}>{language.label}</option>)}</select></label>
      <label className="general-language"><span>{tr("画面质量")}</span><select value={quality} onChange={(event) => setQuality(event.target.value as Quality)}>{QUALITIES.map((q) => <option key={q.id} value={q.id}>{tr(q.label)}</option>)}</select></label>
    </section>
    {features.shell ? <>
      <NetworkPanel />
      <StageApiPanel />
      <NeuroPanel characters={participants(scene).filter((character) => character.lines === 'ai' && !character.remote)} onStart={(character) => talk.startChat('public', character)} />
    </> : <section className="desktop-more">
      <h3>{tr("桌面版更多能力")}</h3>
      <p className="hint">{tr("手机与 VMC/OSC 面捕、全局热键、外部控制 API、游戏互动，以及 Ollama / Voicebox 等本机服务。")}</p>
      <div className="row">
        <a className="button" href={RELEASES} target="_blank" rel="noopener noreferrer"><Download size={14} />{tr("下载桌面版")}</a>
        {onDesktop && <button onClick={onDesktop}>{tr("查看网页版与桌面版区别")}</button>}
      </div>
    </section>}
    <ResetPreferences onResetLayout={onResetLayout} />
    <section className="general-about">
      <h3>{tr("关于")}</h3>
      <div className="about-brand"><img src={`${import.meta.env.BASE_URL}${PRODUCT.full}`} alt={PRODUCT.name} style={{ width: PRODUCT.fullWidth }} /><span className="about-version num">v{__STAGE_VERSION__}{!features.shell && ` · ${tr("网页版")}`}</span></div>
      <p>{tr("面捕出镜、AI 互动和朋友同台。")}</p>
      {/* the desktop app's check for a newer release (appUpdate.ts) */}
      {update && <><label className="switch about-updates"><span>{tr("有新版本时提醒我")}</span><input type="checkbox" checked={update.check} onChange={(event) => appUpdate.check(event.target.checked)} /><i /></label>
        <p className="hint">{tr("每天在 GitHub 上看一次有没有新版本，只给出下载页的链接，不会自己下载或安装。")}</p></>}
      <span className="about-player">{tr("由 LivLiv Player 驱动")}</span>
      <p className="about-legal">© LivLiv (livliv.ai)<br />{tr("代码采用 Apache 2.0 许可，精选角色另有自己的许可。")}</p>
      <div className="about-links">{onDesktop && <button className="link" onClick={onDesktop}>{tr("桌面版")}</button>}<a href={SITE.url} target="_blank" rel="noopener noreferrer">{SITE.name}<ExternalLink size={12} /></a><a href={REPO} target="_blank" rel="noopener noreferrer">{tr("项目源码")}<ExternalLink size={12} /></a><a href={`${REPO}/blob/main/stage/public/characters/LICENSE.md`} target="_blank" rel="noopener noreferrer">{tr("角色许可")}<ExternalLink size={12} /></a><a href={`${import.meta.env.BASE_URL}licenses/THIRD-PARTY-NOTICES.txt`} target="_blank" rel="noopener noreferrer">{tr("第三方许可")}<ExternalLink size={12} /></a><a href="https://github.com/livliv-dev/player" target="_blank" rel="noopener noreferrer">LivLiv Player<ExternalLink size={12} /></a></div>
    </section>
  </div>
}
