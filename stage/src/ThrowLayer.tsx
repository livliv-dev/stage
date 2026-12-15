// The props viewers throw (throws.ts), over the stage's characters, in the editor and the output window alike: one
// canvas the stage's size that draws only while a prop is in the air, at the screen's own pixels up to twice the
// stage's.
import { useEffect, useRef } from 'react'
import { inAir, onFlights } from './throws'
import { paintFlights } from './throwPlan'
import { loadedProps, propImages } from './throwProps'

export function ThrowLayer({ w, h, scale }: { w: number; h: number; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let frame = 0, drawn = false
    const draw = () => {
      frame = 0
      const canvas = ref.current, g = canvas?.getContext('2d')
      if (!canvas || !g) return
      const list = inAir()
      if (!list.length && !drawn) return
      const k = Math.min(2, Math.max(0.25, (window.devicePixelRatio || 1) * scale)), W = Math.round(w * k), H = Math.round(h * k)
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(k, 0, 0, k, 0, 0)
      paintFlights(g, list, loadedProps())
      drawn = list.length > 0
      if (drawn) frame = requestAnimationFrame(draw)
    }
    const kick = () => { if (!frame) frame = requestAnimationFrame(draw) }
    propImages()  // loading, so the first throw is drawn from its first frame
    const off = onFlights(kick)
    kick()
    return () => { off(); cancelAnimationFrame(frame) }
  }, [w, h, scale])
  return <canvas ref={ref} className="throw-layer" aria-hidden="true" width={1} height={1} style={{ width: w, height: h }} />
}
