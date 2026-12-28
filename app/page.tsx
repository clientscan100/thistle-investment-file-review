import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ThistleLogo } from '@/components/app/brand-mark'
import { CookieSettingsButton } from '@/components/common/cookie-settings-button'
import { DemoVideo } from '@/components/home/demo-video'
import { Button } from '@/components/ui/button'
import { getRequestUser } from '@/lib/auth/session'

export const metadata: Metadata = {
  description:
    'See how FileTrace reads investment advice files, scores how reliable each section is, and lists what needs checking.',
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
}

const STEPS = [
  { title: 'Upload', text: 'Drop the PDF, Word, image or text files into the client’s case.' },
  { title: 'Check the reading', text: 'Every page is read and checked against the file’s own text. Anything unclear is marked, so you only look where it matters.' },
  { title: 'Generate the assessment', text: 'One click fills in the Investment Advice Assessment (IAAT) from the case’s documents.' },
  { title: 'Review and download', text: 'Each answer shows the page it came from, and conflicts are left for you to decide. Then download the finished workbook.' },
]

export default async function Home() {
  const { user } = await getRequestUser()
  if (user) redirect('/dashboard')

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="bg-brand text-brand-foreground">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <span className="flex items-center gap-3 sm:gap-4">
            <ThistleLogo variant="light" className="w-28 sm:w-36" />
            <span aria-hidden="true" className="h-8 w-px bg-brand-foreground/30" />
            <span className="font-serif text-xl font-semibold">FileTrace</span>
          </span>
          <Button asChild variant="secondary">
            <Link href="/signin">Sign in</Link>
          </Button>
        </div>
      </header>

      <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-10 px-6 py-10 md:py-14">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex max-w-2xl flex-col gap-3">
            <h1 className="font-serif text-4xl font-semibold leading-tight text-brand text-balance md:text-5xl">
              Investment file review, from client file to clear results
            </h1>
            <p className="text-lg leading-relaxed text-muted-foreground text-pretty">
              FileTrace reads the documents in a client’s case and shows you what it found, how sure it is, and what still
              needs a person to check.
            </p>
          </div>
          <Button asChild size="lg" className="self-start md:self-auto">
            <Link href="/signup">Create an account</Link>
          </Button>
        </div>

        <section aria-labelledby="demo-heading" className="flex flex-col gap-8">
          <h2 id="demo-heading" className="sr-only">
            How FileTrace works
          </h2>
          <DemoVideo describedBy="demo-steps" />
          <ol id="demo-steps" className="flex flex-col gap-6 md:flex-row md:gap-10">
            {STEPS.map((step) => (
              <li key={step.title} className="flex flex-1 flex-col gap-1.5">
                <h3 className="font-serif text-lg font-semibold text-brand">{step.title}</h3>
                <p className="leading-relaxed text-muted-foreground text-pretty">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">
            The video uses made-up data and has no sound. Reading and generating times are shortened.
          </p>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8">
          <ThistleLogo className="w-40" />
          <CookieSettingsButton />
        </div>
      </footer>
    </div>
  )
}
