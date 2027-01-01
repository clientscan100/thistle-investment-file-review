'use client'

import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { AMOUNTS, ANSWERS, KIND, type AnswerId } from './evidence-data'
import styles from './home.module.css'

type Cord = { d: string; x: number; y: number; sx: number; sy: number }

const SCENE_STYLE: CSSProperties = {
  position: 'relative',
  maxWidth: 1240,
  margin: '0 auto',
  boxSizing: 'border-box',
  padding: '28px clamp(20px, 4vw, 48px) 96px',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '48px 56px',
  alignItems: 'flex-start',
}

const ANSWER_STYLE: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  padding: '17px 24px',
  border: 0,
  borderTop: '1px solid #A9B5AD',
  background: 'transparent',
  font: 'inherit',
  color: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
}

const SHEET_STYLE: CSSProperties = {
  flex: '1 1 auto',
  boxSizing: 'border-box',
  position: 'relative',
  background: 'linear-gradient(100deg, #EEF1EF 0%, #fff 22%)',
  boxShadow: '1px 1px 0 #C2CCC5, 0 10px 18px -10px rgba(48,3,56,.35)',
  padding: '28px clamp(24px, 4vw, 52px) 36px',
}

const near = (a: Cord[], b: Cord[]) =>
  a.length === b.length &&
  a.every((c, i) => c.d === b[i].d && c.x === b[i].x && c.y === b[i].y && c.sx === b[i].sx && c.sy === b[i].sy)

// Works out both ends of every cord from where things are on screen right now,
// so it stays correct while the scene tilts, resizes or changes font.
function measureCords(scene: HTMLElement): Cord[] {
  const box = scene.getBoundingClientRect()
  const at = (r: DOMRect) => ({ l: r.left - box.left, r: r.right - box.left, y: r.top + r.height / 2 - box.top })
  const dot = scene.querySelector('[data-active="true"]')
  if (!dot) return []
  const from = at(dot.getBoundingClientRect())
  const lines: Cord[] = []
  scene.querySelectorAll<HTMLElement>('[data-mark="1"]').forEach((m) => {
    const rect = m.getClientRects()[0]
    const article = m.closest('article')
    if (!rect || !article) return
    const first = at(rect)
    const sheet = at(article.getBoundingClientRect())
    const wide = sheet.l > from.r
    const sx = (from.l + from.r) / 2
    const sy = from.y
    const ex = wide ? first.l - 8 : first.r + 8
    const ey = first.y
    const mx = wide ? (from.r + sheet.l) / 2 : sheet.r + 8
    const dy = ey - sy
    const dir = Math.sign(dy)
    const r = Math.min(18, Math.abs(dy) / 2, Math.abs(mx - sx), Math.abs(ex - mx))
    const t = Math.sign(ex - mx)
    const d =
      r < 1
        ? `M${sx} ${sy}L${ex} ${ey}`
        : `M${sx} ${sy}H${mx - r}Q${mx} ${sy} ${mx} ${sy + dir * r}V${ey - dir * r}Q${mx} ${ey} ${mx + t * r} ${ey}H${ex}`
    lines.push({ d, x: ex, y: ey, sx, sy })
  })
  return lines
}

export function EvidenceScene() {
  const sceneRef = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<AnswerId>('risk')
  const [choice, setChoice] = useState<number | null>(null)
  const [turn, setTurn] = useState(0)
  const [cords, setCords] = useState<Cord[]>([])
  const tilt = useRef({ now: { x: 0, y: 0 }, goal: { x: 0, y: 0 }, frame: 0 })

  const redraw = useCallback(() => {
    const scene = sceneRef.current
    if (!scene) return
    const next = measureCords(scene)
    setCords((prev) => (near(prev, next) ? prev : next))
  }, [])

  useLayoutEffect(() => {
    redraw()
  }, [picked, choice, redraw])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const observer = new ResizeObserver(redraw)
    observer.observe(scene)
    document.fonts.ready.then(redraw)
    return () => observer.disconnect()
  }, [redraw])

  const ease = useCallback(
    function step() {
      const t = tilt.current
      const scene = sceneRef.current
      if (!scene) {
        t.frame = 0
        return
      }
      t.now.x += (t.goal.x - t.now.x) * 0.12
      t.now.y += (t.goal.y - t.now.y) * 0.12
      const done = Math.abs(t.goal.x - t.now.x) + Math.abs(t.goal.y - t.now.y) < 0.01
      if (done) {
        t.now.x = t.goal.x
        t.now.y = t.goal.y
      }
      scene.style.setProperty('--tx', `${t.now.x.toFixed(3)}deg`)
      scene.style.setProperty('--ty', `${t.now.y.toFixed(3)}deg`)
      redraw()
      t.frame = done ? 0 : requestAnimationFrame(step)
    },
    [redraw],
  )

  useEffect(() => {
    const t = tilt.current
    return () => cancelAnimationFrame(t.frame)
  }, [])

  const lean = useCallback(
    (x: number, y: number) => {
      const t = tilt.current
      t.goal.x = x
      t.goal.y = y
      if (!t.frame) t.frame = requestAnimationFrame(ease)
    },
    [ease],
  )

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (!window.matchMedia('(min-width: 1024px)').matches) return
    const b = e.currentTarget.getBoundingClientRect()
    lean(-((e.clientY - b.top) / b.height - 0.5) * 4, ((e.clientX - b.left) / b.width - 0.5) * 6)
  }

  const pick = useCallback((id: AnswerId) => {
    setPicked(id)
    setTurn((n) => n + 1)
  }, [])

  const settle = useCallback((n: number) => {
    setChoice((c) => (c === n ? null : n))
    setTurn((t) => t + 1)
  }, [])

  return (
    <div
      ref={sceneRef}
      id="scene"
      className={styles.scene}
      style={SCENE_STYLE}
      onPointerMove={onPointerMove}
      onPointerLeave={() => lean(0, 0)}
    >
      <div style={{ flex: '1 1 440px', minWidth: 0 }}>
        <div className={styles.left} style={{ position: 'relative' }}>
          <div
            className={styles.back}
            aria-hidden="true"
            style={{ position: 'absolute', inset: 0, borderRadius: 10, background: 'rgba(40,20,48,.32)', filter: 'blur(26px)', transform: 'translateZ(-70px) translate(-14px, 46px)' }}
          />
          <div className={`${styles.back} ${styles.slab}`} aria-hidden="true" style={{ backgroundColor: '#1F0125', transform: 'translateZ(-22px)' }} />
          <div className={`${styles.back} ${styles.slab}`} aria-hidden="true" style={{ backgroundColor: '#1F0125', transform: 'translateZ(-16px)' }} />
          <div className={`${styles.back} ${styles.slab}`} aria-hidden="true" style={{ backgroundColor: '#1F0125', transform: 'translateZ(-10px)' }} />
          <div className={styles.slab} aria-hidden="true" style={{ backgroundColor: '#300338' }} />
          <div style={{ position: 'relative', transformStyle: 'preserve-3d', transform: 'translateZ(1px)', padding: '20px 14px 14px' }}>
            <div style={{ padding: '0 10px 16px', fontSize: 16, color: '#EADFED' }}>Select an answer to see where it came from. Sample data.</div>
            <div style={{ position: 'relative', transformStyle: 'preserve-3d' }}>
              <div className={styles.slab} aria-hidden="true" style={{ borderRadius: 6, backgroundColor: '#E6EBE8' }} />
              <div style={{ display: 'contents' }}>
                <AnswerButtons picked={picked} choice={choice} onPick={pick} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ flex: '1 1 440px', minWidth: 0 }}>
        <div className={styles.right} style={{ position: 'relative' }}>
          <div
            className={styles.back}
            aria-hidden="true"
            style={{ position: 'absolute', inset: 0, background: 'rgba(40,20,48,.32)', filter: 'blur(28px)', transform: 'translateZ(-90px) translate(20px, 50px)' }}
          />
          {PAPER_LAYERS.map((layer) => (
            <div
              key={layer.z}
              className={styles.back}
              aria-hidden="true"
              style={{ position: 'absolute', inset: 0, background: layer.bg, boxShadow: '1px 1px 0 #AEBAB2', transform: layer.transform }}
            />
          ))}
          <div aria-live="polite" style={{ position: 'relative', minHeight: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Sheets picked={picked} choice={choice} onSettle={settle} />
          </div>
        </div>
      </div>

      <CordLayer cords={cords} trace={turn % 2 ? styles.traceB : styles.traceA} />
    </div>
  )
}

const PAPER_LAYERS = [
  { z: -54, bg: '#CBD4CE', transform: 'translateZ(-54px) translate(16px, 16px) rotate(0.9deg)' },
  { z: -45, bg: '#D6DDD8', transform: 'translateZ(-45px) translate(12px, 15px) rotate(-0.5deg)' },
  { z: -36, bg: '#DDE3DF', transform: 'translateZ(-36px) translate(12px, 10px) rotate(0.5deg)' },
  { z: -27, bg: '#E4E9E6', transform: 'translateZ(-27px) translate(7px, 9px) rotate(-0.3deg)' },
  { z: -18, bg: '#EBEFEC', transform: 'translateZ(-18px) translate(6px, 5px) rotate(0.25deg)' },
  { z: -9, bg: '#F2F5F3', transform: 'translateZ(-9px) translate(3px, 3px) rotate(0deg)' },
]

const AnswerButtons = memo(function AnswerButtons({
  picked,
  choice,
  onPick,
}: {
  picked: AnswerId
  choice: number | null
  onPick: (id: AnswerId) => void
}) {
  return (
    <>
      {ANSWERS.map((a) => {
        const settled = a.kind === 'conflict' && choice !== null
        const kind = KIND[settled ? 'settled' : a.kind]
        const current = a.id === picked
        return (
          <button
            key={a.id}
            type="button"
            className={styles.answer}
            aria-pressed={current}
            onClick={() => onPick(a.id)}
            style={ANSWER_STYLE}
          >
            <span style={{ flex: '1 1 auto', minWidth: 0, display: 'block' }}>
              <span style={{ display: 'block', fontSize: 15, lineHeight: 1.35, color: '#4B5650' }}>{a.label}</span>
              <span style={{ display: 'block', fontSize: 19, lineHeight: 1.35, fontWeight: 650 }}>
                {settled ? AMOUNTS[choice] : a.value}
              </span>
            </span>
            <span style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 7, fontSize: 16, fontWeight: 600, color: kind.color }}>
              <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
                <path d={kind.shape} fill={kind.fill} stroke={kind.color} strokeWidth={2} strokeLinejoin="round" />
              </svg>
              {kind.status}
            </span>
            <span
              data-dot={a.id}
              data-active={current}
              style={{ flex: 'none', width: 10, height: 10, borderRadius: '50%', background: current ? '#8A2BA0' : '#8E9B93' }}
            />
          </button>
        )
      })}
    </>
  )
})

const Sheets = memo(function Sheets({
  picked,
  choice,
  onSettle,
}: {
  picked: AnswerId
  choice: number | null
  onSettle: (n: number) => void
}) {
  const current = ANSWERS.find((a) => a.id === picked) ?? ANSWERS[0]
  const two = current.kind === 'conflict'
  return (
    <>
      {current.sheets.map((sheet, n) => {
        const used = two && choice === n
        const off = two && choice !== null && !used
        return (
          <article key={`${current.id}-${n}`} style={SHEET_STYLE}>
            <div
              style={{ display: 'flex', justifyContent: 'space-between', gap: 16, paddingBottom: 12, marginBottom: 22, borderBottom: '1px solid #CBD4CE', fontSize: 15, color: '#4B5650' }}
            >
              <span>{sheet.doc}</span>
              <span>{sheet.page}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 16px', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 24, lineHeight: 1.2, fontWeight: 700 }}>{sheet.title}</h2>
              {two ? (
                <button
                  type="button"
                  className={styles.use}
                  aria-pressed={used}
                  onClick={() => onSettle(n)}
                  style={{
                    minHeight: 44,
                    padding: '0 16px',
                    border: '2px solid #8A2BA0',
                    borderRadius: 6,
                    background: used ? '#8A2BA0' : '#FFFFFF',
                    color: used ? '#FFFFFF' : '#6F1F83',
                    font: 'inherit',
                    fontSize: 16,
                    fontWeight: 650,
                    cursor: 'pointer',
                  }}
                >
                  {used ? 'Using ' : 'Use '}
                  {AMOUNTS[n]}
                </button>
              ) : null}
            </div>
            {sheet.blocks.map((b, i) => (
              <Fragment key={i}>
                {b.q ? <div style={{ marginTop: 16, fontSize: 15, fontWeight: 650 }}>{b.q}</div> : null}
                <p
                  style={{
                    margin: '4px 0 0',
                    fontFamily: b.hand ? 'var(--font-home-hand), cursive' : 'inherit',
                    fontSize: b.hand ? 28 : 17,
                    lineHeight: 1.5,
                  }}
                >
                  {b.pre}
                  {b.mark ? (
                    <mark
                      data-mark={off ? '0' : '1'}
                      style={{
                        background: off ? '#E3E8E5' : '#EBCDF3',
                        color: '#300338',
                        padding: '2px 4px',
                        marginLeft: -4,
                        boxDecorationBreak: 'clone',
                        WebkitBoxDecorationBreak: 'clone',
                      }}
                    >
                      {b.mark}
                    </mark>
                  ) : null}
                  {b.post}
                </p>
              </Fragment>
            ))}
          </article>
        )
      })}
    </>
  )
})

function CordLayer({ cords, trace }: { cords: Cord[]; trace: string }) {
  return (
    <svg
      aria-hidden="true"
      style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}
    >
      <defs>
        <radialGradient id="home-pin" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#D99BE8" />
          <stop offset=".45" stopColor="#8A2BA0" />
          <stop offset="1" stopColor="#5A176A" />
        </radialGradient>
      </defs>
      <g>
        {cords.map((c, i) => (
          <g key={i} style={{ filter: 'drop-shadow(3px 9px 5px rgba(48,3,56,.4))' }}>
            <path className={trace} d={c.d} pathLength={1} fill="none" stroke="#6F1F83" strokeWidth={7} strokeLinecap="round" strokeDasharray={1} strokeDashoffset={0} />
            <path className={trace} d={c.d} pathLength={1} fill="none" stroke="#A647BC" strokeWidth={3} strokeLinecap="round" strokeDasharray={1} strokeDashoffset={0} transform="translate(-0.8 -1.2)" />
            <circle cx={c.sx} cy={c.sy} r={9} fill="url(#home-pin)" />
            <circle cx={c.x} cy={c.y} r={9} fill="url(#home-pin)" />
          </g>
        ))}
      </g>
    </svg>
  )
}
