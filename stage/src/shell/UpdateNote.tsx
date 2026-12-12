// A newer LivLiv Stage is out (appUpdate.ts): a small note at the top of the stage, beside the right panel, with a link
// to its release page (it opens in the browser) and × to close it for that version.
import { Download, X } from 'lucide-react'
import { appUpdate, useAppUpdate } from '../appUpdate'
import { PRODUCT } from '../core/product'
import { tr } from '../i18n'
import type { Insets } from '../Stage'

export function UpdateNote({ insets }: { insets: Insets }) {
  const newer = useAppUpdate()?.newer
  if (!newer) return null
  return (
    <div className="update-note" role="status" style={{ right: insets.right + 16 }}>
      <Download size={15} />
      <span>{tr('{0} {1} 已发布', PRODUCT.name, newer.version)}</span>
      <a href={newer.url} target="_blank" rel="noopener noreferrer">{tr('去下载页')}</a>
      <button className="icon" aria-label={tr('关闭')} onClick={() => appUpdate.dismiss(newer.version)}><X size={14} /></button>
    </div>
  )
}
