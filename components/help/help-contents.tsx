export type HelpTopic = { id: string; title: string }

export function HelpContents({ topics }: { topics: HelpTopic[] }) {
  return (
    <nav aria-label="On this page" className="lg:sticky lg:top-6 lg:w-56 lg:shrink-0 lg:self-start">
      <p className="px-3 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">On this page</p>
      <ul className="flex flex-col gap-1">
        {topics.map((topic) => (
          <li key={topic.id}>
            <a
              href={`#${topic.id}`}
              className="flex min-h-10 items-center rounded-md px-3 text-sm font-medium text-foreground transition-colors hover:bg-brand-muted focus-visible:outline-2 focus-visible:outline-brand"
            >
              {topic.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
