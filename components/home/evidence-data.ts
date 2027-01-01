export type AnswerId = 'risk' | 'goal' | 'mortgage' | 'charge'
export type StatusKind = 'found' | 'check' | 'settled' | 'conflict'

export type Block = {
  q: string
  pre?: string
  mark?: string
  post?: string
  hand?: boolean
}

export type Sheet = {
  doc: string
  page: string
  title: string
  blocks: Block[]
}

export type Answer = {
  id: AnswerId
  label: string
  value: string
  kind: Exclude<StatusKind, 'settled'>
  sheets: Sheet[]
}

export const KIND: Record<StatusKind, { status: string; color: string; fill: string; shape: string }> = {
  found: { status: 'Found', color: '#300338', fill: 'none', shape: 'M2 8.5l4 4 8-9' },
  check: { status: 'To check', color: '#8C4F00', fill: 'none', shape: 'M8 2l6.5 12h-13z' },
  settled: { status: 'Settled', color: '#300338', fill: 'none', shape: 'M2 8.5l4 4 8-9' },
  conflict: { status: 'Conflict', color: '#B3261E', fill: '#B3261E', shape: 'M8 2l6 6-6 6-6-6z' },
}

export const ANSWERS: Answer[] = [
  {
    id: 'risk',
    label: 'Attitude to risk',
    value: 'Balanced',
    kind: 'found',
    sheets: [
      {
        doc: 'Fact find',
        page: 'Page 4',
        title: 'Your attitude to risk',
        blocks: [
          { q: 'How would you describe your investment experience?', pre: 'I have held a stocks and shares ISA for eleven years and a workplace pension before that.' },
          { q: 'How would you feel if your investments fell in value?', pre: 'Uncomfortable, but I would leave them alone for a few years.' },
          { q: 'Agreed risk profile', mark: 'Balanced', post: ', following discussion with the adviser.' },
          { q: 'How long do you expect to invest for?', pre: 'At least ten years.' },
        ],
      },
    ],
  },
  {
    id: 'goal',
    label: 'Planned withdrawals',
    value: '£9,000 a year',
    kind: 'check',
    sheets: [
      {
        doc: 'Fact find',
        page: 'Page 5',
        title: 'Your family and plans',
        blocks: [
          { q: 'Do you have children or grandchildren?', pre: 'Two children and three grandchildren.' },
          { q: 'Do you plan to support them financially?', pre: 'Yes.' },
          { q: 'Notes', mark: 'help with uni fees, about 9k a year', hand: true },
          { q: 'Do you expect to receive an inheritance?', pre: 'No.' },
          { q: 'Do you have a will?', pre: 'Yes, last updated in 2021.' },
        ],
      },
    ],
  },
  {
    id: 'mortgage',
    label: 'Monthly mortgage payment',
    value: '£640 or £460',
    kind: 'conflict',
    sheets: [
      {
        doc: 'Fact find',
        page: 'Page 3',
        title: 'Monthly spending',
        blocks: [
          { q: 'Mortgage', mark: '£640' },
          { q: 'Utilities', pre: '£210' },
        ],
      },
      {
        doc: 'Mortgage statement',
        page: 'Page 1',
        title: 'Your payments',
        blocks: [
          { q: 'Payment due each month', mark: '£460' },
          { q: 'Remaining term', pre: '6 years 4 months' },
        ],
      },
    ],
  },
  {
    id: 'charge',
    label: 'Ongoing adviser charge',
    value: '0.75% a year',
    kind: 'found',
    sheets: [
      {
        doc: 'Suitability report',
        page: 'Page 7',
        title: 'What you will pay',
        blocks: [
          { q: 'Initial charge', pre: 'A one-off charge of 2% of the amount you invest, taken before the money is invested.' },
          { q: 'Ongoing charge', pre: 'For our yearly review and continued advice you will pay ', mark: '0.75% a year', post: ' of the value of your investments.' },
          { q: 'How charges are taken', pre: 'Charges are deducted monthly from your account by the platform.' },
        ],
      },
    ],
  },
]

export const AMOUNTS = ['£640', '£460']
