import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { CookieSettingsButton } from '@/components/common/cookie-settings-button'
import { EvidenceScene } from './evidence-scene'
import { atkinson, caveat } from './home-fonts'
import {
  StatusConflict,
  StatusFound,
  StatusToCheck,
  StepCheck,
  StepGenerate,
  StepReview,
  StepUpload,
} from './illustrations'
import { WatchDemo } from './watch-demo'
import styles from './home.module.css'

const GUTTER = 'clamp(20px, 4vw, 48px)'
const WRAP: CSSProperties = { maxWidth: 1120, margin: '0 auto', boxSizing: 'border-box' }
const SECTION_HEADING: CSSProperties = {
  margin: 0,
  fontSize: 'clamp(24px, 2.6vw, 32px)',
  lineHeight: 1.1,
  fontWeight: 700,
  letterSpacing: '-0.02em',
  textWrap: 'balance',
}

const STEPS: { Art: () => ReactNode; title: string; text: string }[] = [
  { Art: StepUpload, title: 'Upload', text: 'Drop the PDF, Word, image or text files into the client’s case.' },
  { Art: StepCheck, title: 'Check the reading', text: 'Every page is read and checked against the file’s own text. Anything unclear is marked.' },
  { Art: StepGenerate, title: 'Generate the assessment', text: 'One click fills in the Investment Advice Assessment (IAAT) from the case’s documents.' },
  { Art: StepReview, title: 'Review and download', text: 'Follow each answer to its page, settle any conflicts, then download the finished workbook.' },
]

const STATUSES: { Art: () => ReactNode; title: string; color?: string; text: string }[] = [
  { Art: StatusFound, title: 'Found', text: 'The reading matches the file’s own text. The source page is shown next to the answer.' },
  { Art: StatusToCheck, title: 'To check', color: '#F5BE7A', text: 'Something was unclear, such as a handwritten note. You read the passage and confirm it.' },
  { Art: StatusConflict, title: 'Conflict', color: '#FFA79E', text: 'Two documents disagree. You see both passages and decide which one is right.' },
]

function StepCord({ joined }: { joined: boolean }) {
  return (
    <div aria-hidden="true" style={{ position: 'relative', height: 16, margin: '8px 0 12px' }}>
      {joined ? (
        <span
          className={styles.cord}
          style={{
            position: 'absolute',
            left: 8,
            right: -8,
            top: 6,
            height: 6,
            borderRadius: 3,
            background: 'linear-gradient(#B45FC8, #8A2BA0 45%, #5A176A)',
            boxShadow: '0 7px 7px -2px rgba(48,3,56,.28)',
          }}
        />
      ) : null}
      <span
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 16,
          height: 16,
          borderRadius: '50%',
          background: 'radial-gradient(circle at 35% 30%, #D99BE8, #8A2BA0 48%, #5A176A)',
        }}
      />
    </div>
  )
}

export function HomePage() {
  return (
    <div
      className={`${atkinson.variable} ${caveat.variable} ${styles.root}`}
      style={{
        fontFamily: "var(--font-home-sans), 'Atkinson Hyperlegible', Verdana, sans-serif",
        fontSize: 15,
        lineHeight: 1.5,
        color: '#300338',
        background: '#DCE3DE',
      }}
    >
      <header
        style={{
          ...WRAP,
          padding: `10px ${GUTTER}`,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <svg width={30} height={27} viewBox="0 0 40 36" fill="none" aria-hidden="true">
            <path d="M4 3h13l7 7v23H4z" fill="#fff" stroke="#300338" strokeWidth={2.5} strokeLinejoin="round" />
            <path d="M10 21h24" stroke="#8A2BA0" strokeWidth={3} />
            <circle cx={35} cy={21} r={4} fill="#8A2BA0" />
          </svg>
          <div style={{ fontSize: 20, fontWeight: 750, letterSpacing: '-0.01em' }}>FileTrace</div>
        </div>
        <Link href="/signin" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontWeight: 600, textUnderlineOffset: 4 }}>
          Sign in
        </Link>
      </header>

      <main id="main-content">
        <section style={{ background: 'linear-gradient(180deg, #DCE3DE 0%, #E6EBE8 46%, #C6D0C9 100%)', overflow: 'clip' }}>
          <div
            style={{
              ...WRAP,
              padding: `12px ${GUTTER} 0`,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '16px 48px',
            }}
          >
            <h1
              style={{
                flex: '1 1 440px',
                margin: 0,
                paddingTop: 2,
                fontSize: 'clamp(28px, 3.2vw, 40px)',
                lineHeight: 1.05,
                fontWeight: 750,
                letterSpacing: '-0.03em',
                textWrap: 'balance',
              }}
            >
              Investment file review, from client file to clear results
            </h1>
            <div style={{ flex: '1 1 380px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ margin: 0, fontSize: 16, maxWidth: '34em' }}>
                FileTrace reads the documents in a client’s investment case, fills in the assessment and traces every answer to its
                page, so you only check what needs a person.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 28px' }}>
                <Link
                  href="/signup"
                  className={`${styles.primary} ${styles.press}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 44,
                    padding: '0 20px',
                    background: '#8A2BA0',
                    borderRadius: 6,
                    boxShadow: '0 3px 0 #5A176A, 0 10px 14px -8px rgba(48,3,56,.5)',
                    fontWeight: 650,
                    fontSize: 16,
                    textDecoration: 'none',
                  }}
                >
                  Create an account
                </Link>
                <WatchDemo />
              </div>
            </div>
          </div>

          <EvidenceScene />
        </section>

        <section style={{ background: '#300338', color: '#fff' }}>
          <div style={{ ...WRAP, padding: `40px ${GUTTER} 44px` }}>
            <h2 style={{ ...SECTION_HEADING, maxWidth: '18em', fontWeight: 700 }}>You only look where it matters</h2>
            <div
              style={{
                marginTop: 24,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
                gap: '24px 40px',
              }}
            >
              {STATUSES.map(({ Art, title, color, text }) => (
                <div key={title}>
                  <Art />
                  <h3
                    style={{
                      margin: '0 0 6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      fontSize: 20,
                      lineHeight: 1.2,
                      fontWeight: 700,
                      color,
                    }}
                  >
                    {title}
                  </h3>
                  <p style={{ margin: 0, color: '#EADFED' }}>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section style={{ background: '#E9EEEB' }}>
          <div style={{ ...WRAP, padding: `40px ${GUTTER} 48px` }}>
            <h2 style={{ ...SECTION_HEADING, margin: '0 0 20px' }}>From client file to finished workbook</h2>
            <ol className={styles.steps} style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '28px 0' }}>
              {STEPS.map(({ Art, title, text }, i) => (
                <li key={title} style={{ display: 'flex', flexDirection: 'column' }}>
                  <Art />
                  <StepCord joined={i < STEPS.length - 1} />
                  <h3 style={{ margin: '0 0 4px', paddingRight: 24, fontSize: 17, lineHeight: 1.3, fontWeight: 700 }}>{title}</h3>
                  <p style={{ margin: 0, paddingRight: 28 }}>{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section style={{ background: '#8A2BA0', color: '#fff' }}>
          <div
            style={{
              ...WRAP,
              padding: `28px ${GUTTER}`,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px 48px',
            }}
          >
            <h2 style={SECTION_HEADING}>Start with one client’s case</h2>
            <Link
              href="/signup"
              className={`${styles.invert} ${styles.press}`}
              style={{
                boxShadow: '0 3px 0 #CDBBD2, 0 10px 14px -8px rgba(29,1,34,.6)',
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 44,
                padding: '0 20px',
                background: '#fff',
                borderRadius: 4,
                fontWeight: 650,
                fontSize: 16,
                textDecoration: 'none',
              }}
            >
              Create an account
            </Link>
          </div>
        </section>
      </main>

      <footer
        style={{
          ...WRAP,
          padding: `14px ${GUTTER}`,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px 32px',
          fontSize: 14,
        }}
      >
        <div>FileTrace is made by Thistle Consulting, part of the Thistle Group.</div>
        <CookieSettingsButton className={styles.cookie} />
      </footer>
    </div>
  )
}
