import type { DocumentType } from '@/lib/iaat/document-types'

export type FieldKind = 'text' | 'name' | 'date' | 'money' | 'percent' | 'list' | 'count'
/** Red, green and blue text in the template. */
export type Importance = 'essential' | 'supporting' | 'minor'
export type SectionId =
  | 'firm'
  | 'advice'
  | 'client'
  | 'partner'
  | 'objectives'
  | 'risk'
  | 'knowledge'
  | 'expenditure'
  | 'retirement'
  | 'finances'
  | 'partner_finances'
  | 'existing'
  | 'product'
export type Period = 'current' | 'retirement'

export type FieldDef = {
  id: string
  section: SectionId
  label: string
  kind: FieldKind
  importance: Importance
  /** What to look for. Sent to the AI. */
  guidance: string
  /** Preferred source first. Decides which value is shown when documents disagree. */
  sources: DocumentType[]
  options?: readonly string[]
  /** The report's own wording may be kept when nothing on the list fits. */
  allowOffList?: boolean
  /** Always an interpretation, so it is never shown as simply "Found" (unless foundWhen matches the quoted words). */
  judgement?: boolean
  /** For a judgement question: an answer is Found, not Worked out, when its quote matches the pattern for that answer. */
  foundWhen?: Record<string, RegExp>
  /** A risk label that a document calls the old or new name of another is the same answer, not a conflict. */
  renamedLabels?: boolean
  /** A different figure in another document is a Conflict even when the documents date it differently. */
  datesConflict?: boolean
  /** Printed on its own line above the answers written into commentCell. */
  commentHeading?: string
  /** Row in the Core Extraction tab. */
  row: number
  /** Row used instead when the spending is captured annually. */
  annualRow?: number
  /** Set when the answer is not in the usual column for its section. */
  column?: { value: string; source: string | null }
  /** The sheet has no cell for this, so it is written into the section's comments after these words. */
  commentLabel?: string
  /** The comments cell that commentLabel answers are written into. Expenditure comments when not set. */
  commentCell?: string
  /** Answers about the partner, asked only when the advice is for two people. */
  about?: 'partner'
  /** An amount that is monthly or annual, depending on the answer for this period. */
  period?: Period
  /** Answered together by a reader of its own rather than one question at a time. */
  reader?: 'objectives' | 'expenditure' | 'existing'
  /** Shown while the auditor is changing the answer. */
  hint?: string
}

const YES_NO = ['Yes', 'No'] as const
const MARITAL = ['Single', 'Married', 'Civil partners', 'Divorced', 'Widowed/ered', 'Co-habiting', 'Other'] as const
const EMPLOYMENT = ['Employed', 'Self-employed', 'Unemployed', 'Retired', 'Other'] as const
const TAX = ['Nil rate', 'Basic rate', 'Higher rate', 'Additional rate'] as const
const HEALTH = ['Good', 'Fair', 'Poor'] as const
const OWNER = ['Client', 'Spouse/partner', 'Joint'] as const
export const PRODUCT_TYPES = [
  'I - DFM / DIM',
  'I - EIS / SEIS / VCT',
  'I - GIA / ETF / IT / OEIC / UT',
  'I - Inv Bond (Offshore)',
  'I - Inv Bond (Onshore)',
  'I - ISA (Non cash)',
  'I - NMPI (UCIS / SPV)',
  'I - Other',
  'I - P2P / Crowdfunding',
  'I - SCARP',
  'I - Structured Deposit',
  'P - Other',
  'P - PPP / Stakeholder',
  'P - ROPS',
  'P - Section 32',
  'P - SIPP',
  'P - GPP',
] as const

const REPORT: DocumentType[] = ['suitability_report', 'client_agreement', 'fee_agreement']
const FACTS: DocumentType[] = ['fact_find', 'meeting_notes', 'suitability_report']
const PRODUCT: DocumentType[] = ['suitability_report', 'illustration', 'research']

type Spec = Omit<FieldDef, 'section' | 'sources' | 'importance'> & Partial<Pick<FieldDef, 'sources' | 'importance'>>

function section(id: SectionId, sources: DocumentType[], importance: Importance, specs: Spec[]): FieldDef[] {
  return specs.map((s) => ({ sources, importance, ...s, section: id }))
}

const FIRM = section('firm', REPORT, 'supporting', [
  { id: 'firm_name', row: 7, label: 'Firm / Network name', kind: 'name', guidance: 'The advice firm the adviser works for. Use its full name as the Suitability Report gives it, including a legal ending such as Ltd, LLP or plc.' },
  { id: 'firm_frn', row: 8, label: 'FRN', kind: 'text', guidance: 'The advice firm\'s own FCA Firm Reference Number (6 or 7 digits). Not the number of a product provider, platform or network.' },
  { id: 'firm_ar', row: 9, label: 'AR (if different)', kind: 'name', guidance: 'Only when the firm is an Appointed Representative of another firm and says so: the name of the Appointed Representative.', importance: 'minor' },
  { id: 'firm_status', row: 10, label: 'Advice status', kind: 'list', options: ['Independent', 'Restricted'], guidance: 'Whether the firm says its advice is independent or restricted.' },
  { id: 'adviser_name', row: 14, label: 'Adviser name', kind: 'name', guidance: 'The individual adviser who gave the advice and is named on the Suitability Report. Not a paraplanner, researcher or the author of another report.' },
  { id: 'adviser_irn', row: 15, label: 'Adviser reference (IRN)', kind: 'text', guidance: 'The adviser\'s FCA Individual Reference Number, for example ABC01234. Not a report or client reference.' },
])

const ADVICE = section('advice', REPORT, 'essential', [
  { id: 'advice_date', row: 18, label: 'Date of advice', kind: 'date', sources: ['suitability_report'], guidance: 'The date of the Suitability Report itself. Not a meeting, illustration or print date.' },
  { id: 'advice_basis', row: 19, label: 'Initial advice or ongoing review?', kind: 'list', options: ['Initial advice', 'Ongoing review'], judgement: true, foundWhen: { 'Initial advice': /\b(?:first|initial) advice\b|\b(?:not|never) (?:previously )?advised you\b/i }, importance: 'minor', sources: ['suitability_report'], guidance: 'The report should say if it is a periodic review of existing advice. New recommendations for a client the firm did not already review regularly are initial advice.' },
  { id: 'kyc_date', row: 20, label: 'Date of last fact find at time of advice', kind: 'date', sources: ['fact_find'], guidance: 'Return EVERY dated completion or update recorded inside the Fact Find, one value each, including dates against individual entries such as "updated 13/05/2026". In note write "completed" or "updated". Do not include meeting dates, dates of birth, future dates or product dates. Use the Fact Find only.' },
  { id: 'meeting_note_date', row: 21, label: 'Date of last meeting note at time of advice', kind: 'date', importance: 'minor', sources: ['meeting_notes'], guidance: 'Return EVERY date of a client meeting or call recorded in the Meeting Notes, one value each, including the date a note was written when it gives no other date. In note write "meeting" or "note". Do not include dates of birth, future dates, product dates or dates recorded in the Fact Find. Use the Meeting Notes only. If there are no Meeting Notes, return not_found.' },
  { id: 'replacement', row: 22, label: 'Does advice include replacement business?', kind: 'list', options: YES_NO, judgement: true, sources: ['suitability_report'], guidance: 'Yes if the advice moves money out of an existing product into another one (transfer, switch, replace), in full or in part.' },
  { id: 'insistent', row: 23, label: 'Was the client treated as insistent?', kind: 'list', options: YES_NO, judgement: true, importance: 'minor', sources: ['suitability_report', 'meeting_notes'], guidance: 'Only answer if a document mentions an insistent client or customer, or the client going ahead against advice. If it is never mentioned, return not_found.' },
  { id: 'initial_basis', row: 24, label: 'Initial advice charge basis', kind: 'text', importance: 'supporting', judgement: true, foundWhen: { Contingent: /\bonly (?:be )?(?:payable|taken|charged) if\b|\bpayable only (?:if|when)\b|\bnot pay anything\b/i }, guidance: '"Contingent" if the initial charge is only payable when the recommendation goes ahead (for example, taken from the transferred money with nothing payable otherwise). "Non-contingent" if it is payable regardless. Answer only when a document supports it.' },
  { id: 'initial_pounds', row: 25, label: 'Initial advice charge (£)', kind: 'money', guidance: 'The adviser\'s total initial charge in pounds for this advice. If a document states the total, return it as found and quote it. Only when a document splits it between transfers and gives no total, add its parts together, mark that value inferred and quote each part. Never return a part as its own value.' },
  { id: 'initial_percent', row: 26, label: 'Initial advice charge (%)', kind: 'percent', guidance: 'The adviser\'s initial charge as a percentage of the amount invested. Return each different figure found in any document.' },
  { id: 'ongoing_pounds', row: 27, label: 'Ongoing advice charge (£)', kind: 'money', guidance: 'The adviser\'s ongoing charge in pounds PER YEAR, for the first year. Ignore projected charges for later years. If only a monthly figure is given, return the annual equivalent as inferred and say so.' },
  { id: 'ongoing_percent', row: 28, label: 'Ongoing advice charge (%)', kind: 'percent', guidance: 'The adviser\'s ongoing charge as a percentage per year. Adviser charge only, not product, platform or fund charges.' },
])

const person = (who: string) => ({
  surname: `${who} surname. If it is redacted or masked, return unreadable.`,
  first: `${who} first name. If it is redacted or masked, return unreadable.`,
  dob: `${who} date of birth. If it is redacted or masked, return unreadable. Never work it out from an age.`,
  marital: `${who} marital status, matched to the list.`,
  employment: `${who} current employment status at the date of advice, matched to the list.`,
  tax: `${who} highest income tax band at the date of advice. 0% is Nil rate, 20% Basic rate, 40% Higher rate, 45% Additional rate. If the documents point to different bands, including a note about how income is taxed, return each one as a separate value.`,
  resident: `Whether ${who.toLowerCase()} is resident in the UK. Living at a UK address or paying UK tax supports Yes as inferred.`,
  health: `${who} state of health, matched to the list. Use Good only when a document says so or records no health problems.`,
  healthNotes: `Any health conditions recorded for ${who.toLowerCase()}, in one or two sentences using the document's own facts. Look in the health section, including a "Details" row, and in the report's description of the person. Return not_found only if none are recorded.`,
  dependents: `Anyone financially dependent on ${who.toLowerCase()}, in brief. A child or other person who depends on both partners, such as a daughter listed under dependants as "daughter of both", counts for each of them, so give them for ${who.toLowerCase()} too. If a document says there are none, write "None".`,
  vulnerable: `Whether the firm records ${who.toLowerCase()} as vulnerable. Do not make your own assessment.`,
  vulnerableNotes: `What the documents record about ${who.toLowerCase()}'s vulnerability, in brief. Return not_found if nothing is recorded.`,
})

/** In joint advice the documents describe two people, and each question is about one of them. */
const onePerson = (who: 'client' | 'partner') =>
  who === 'client'
    ? ' Answer for the client only, the first-named person when the advice is for two people. Do not return the partner\'s answer as another value.'
    : ' Answer for the partner only, the second-named person. Do not return the client\'s answer as another value.'

function personFields(id: 'client' | 'partner', who: string): FieldDef[] {
  const g = Object.fromEntries(Object.entries(person(who)).map(([key, text]) => [key, text + onePerson(id)])) as ReturnType<typeof person>
  const p = (name: string) => `${id}_${name}`
  return section(id, FACTS, 'essential', [
    { id: p('surname'), row: 41, label: 'Surname', kind: 'name', guidance: g.surname },
    { id: p('first_name'), row: 42, label: 'First name', kind: 'name', guidance: g.first },
    { id: p('dob'), row: 43, label: 'Date of birth', kind: 'date', guidance: g.dob },
    { id: p('marital'), row: 44, label: 'Marital status', kind: 'list', options: MARITAL, guidance: g.marital },
    { id: p('employment'), row: 45, label: 'Employment status', kind: 'list', options: EMPLOYMENT, guidance: g.employment },
    { id: p('tax'), row: 46, label: 'Current tax rate', kind: 'list', options: TAX, guidance: g.tax },
    { id: p('resident'), row: 47, label: 'UK Resident', kind: 'list', options: YES_NO, guidance: g.resident },
    { id: p('health'), row: 48, label: 'Health status', kind: 'list', options: HEALTH, guidance: g.health },
    { id: p('health_notes'), row: 49, label: 'Notes on health (if not good)', kind: 'text', guidance: g.healthNotes, importance: 'supporting' },
    { id: p('dependents'), row: 51, label: 'Notes on any dependents', kind: 'text', guidance: g.dependents },
    { id: p('vulnerable'), row: 53, label: 'Is the client considered vulnerable?', kind: 'list', options: YES_NO, guidance: g.vulnerable },
    { id: p('vulnerable_notes'), row: 54, label: 'Notes on vulnerability', kind: 'text', guidance: g.vulnerableNotes, importance: 'supporting' },
  ])
}

const CLIENT: FieldDef[] = [
  ...section('client', ['suitability_report', 'fact_find'], 'essential', [
    { id: 'life_basis', row: 38, label: 'Was the advice on a single or joint life basis?', kind: 'list', options: ['Single', 'Joint'], judgement: true, guidance: 'Who the recommendation is for. Joint only when the recommendation is made to two people together. A partner appearing in the Fact Find or cashflow does not make the advice joint.' },
  ]),
  ...personFields('client', 'The client\'s'),
]
const PARTNER = personFields('partner', 'The client\'s partner\'s')

const COST_RULE = 'As a percentage. Never include the adviser\'s charge. Never split a combined figure yourself: if only a combined cost is given, return not_found and say so in reason.'

const PRODUCTS = section('product', PRODUCT, 'essential', [
  { id: 'p_type', row: 180, label: 'Product type', kind: 'list', options: PRODUCT_TYPES, allowOffList: true, guidance: 'Match to the list. "P -" are pensions, "I -" are investments. A personal pension that allows self-investment or is described as a SIPP is P - SIPP. If nothing fits, use the document\'s own wording.' },
  { id: 'p_lump', row: 181, label: 'Investment amount - lump sum', kind: 'money', guidance: 'The one-off amount going into this product. If a document states the total going into this product (for example "Total to be transferred"), return that figure as found and quote it. Only when no total is stated and several transfers make up the amount, add them together, mark it inferred and quote each one.' },
  { id: 'p_regular', row: 182, label: 'Investment amount - Regular contributions', kind: 'money', guidance: 'Regular contributions recommended into this product. Put the frequency in note. Use 0 when a document says there are none. Also use 0, marked inferred, when the product is funded only by a lump sum or transfers and the report recommends no regular payments into it.' },
  { id: 'p_owner', row: 183, label: 'Product owner', kind: 'list', options: OWNER, guidance: 'Who will own the product.' },
  { id: 'p_provider', row: 184, label: 'Provider name', kind: 'name', guidance: 'The company that provides the product.' },
  { id: 'p_workplace', row: 185, label: 'Is this the client\'s workplace scheme?', kind: 'list', options: YES_NO, guidance: 'Yes only if this recommended product is the client\'s current employer\'s scheme.' },
  { id: 'p_initial', row: 186, label: 'Initial product cost (%)', kind: 'percent', guidance: `The product or wrapper's own one-off cost. ${COST_RULE}` },
  { id: 'p_ongoing', row: 187, label: 'Ongoing product cost (%)', kind: 'percent', guidance: `The product or wrapper's own yearly cost, when shown separately from platform and fund costs. ${COST_RULE}` },
  { id: 'p_on_platform', row: 188, label: 'Is product held on a platform?', kind: 'list', options: YES_NO, guidance: 'Whether the product is held on an investment platform. A platform charge for the product supports Yes.' },
  { id: 'p_platform', row: 189, label: 'Name of platform', kind: 'name', guidance: 'The platform\'s name. Return not_found if the product is not on a platform or it is not named.' },
  { id: 'p_platform_initial', row: 190, label: 'Initial platform cost (%)', kind: 'percent', importance: 'supporting', guidance: `The platform's one-off cost. ${COST_RULE}` },
  { id: 'p_platform_ongoing', row: 191, label: 'Ongoing platform cost (%)', kind: 'percent', importance: 'supporting', guidance: `The platform's yearly cost. ${COST_RULE}` },
  { id: 'p_dim', row: 192, label: 'Has a DIM been recommended?', kind: 'list', options: YES_NO, judgement: true, foundWhen: { Yes: /\bdiscretionary (?:investment |fund |portfolio )?manage(?:r|ment)\b|\b(?:DIM|DFM)\b/i }, guidance: 'Yes only when a discretionary investment manager (DIM or DFM) will manage the money. Multi-asset or smoothed funds from a provider are not a DIM.' },
  { id: 'p_dim_name', row: 193, label: 'Name of DIM', kind: 'name', guidance: 'The discretionary investment manager\'s name. Return not_found if there is none.' },
  { id: 'p_dim_initial', row: 194, label: 'Initial DIM cost (%)', kind: 'percent', importance: 'supporting', guidance: `The discretionary manager's one-off cost. ${COST_RULE}` },
  { id: 'p_dim_ongoing', row: 195, label: 'Ongoing DIM cost (%)', kind: 'percent', importance: 'supporting', guidance: `The discretionary manager's yearly cost. ${COST_RULE}` },
  { id: 'p_fund_initial', row: 196, label: 'Initial underlying investment cost (%)', kind: 'percent', guidance: `One-off cost of the underlying funds. ${COST_RULE}` },
  { id: 'p_fund_ongoing', row: 197, label: 'Ongoing underlying investment cost (%)', kind: 'percent', guidance: `Yearly cost of the underlying funds or portfolio. ${COST_RULE}` },
  { id: 'p_cost_notes', row: 198, label: 'Additional comments on costs', kind: 'text', importance: 'supporting', guidance: 'Anything about this product\'s costs that the separate cost questions cannot show, such as combined figures, discounts or tiers. In brief.' },
  { id: 'p_nmpi', row: 199, label: 'Are NMPIs or non-standard investments recommended?', kind: 'list', options: YES_NO, judgement: true, foundWhen: { No: /\b(?:no|not|none|without)\b[^.]{0,80}\b(?:unregulated|non-?\s?mainstream|non-?\s?standard|NMPIs?)\b/i }, guidance: 'Whether any non-mainstream pooled investment or non-standard investment (such as unregulated schemes, unlisted shares or overseas property) is recommended in this product. If the recommended funds are named and all are mainstream funds, No as inferred.' },
  { id: 'p_nmpi_name', row: 200, label: 'Name of NMPI or non-standard investment', kind: 'name', guidance: 'Its name. Return not_found if there is none.' },
  { id: 'p_nmpi_provider', row: 201, label: 'Name of provider', kind: 'name', guidance: 'The provider of the non-mainstream or non-standard investment. Return not_found if there is none.' },
  { id: 'p_nmpi_notes', row: 202, label: 'Additional comments on NMPIs', kind: 'text', importance: 'supporting', guidance: 'Anything recorded about it. Return not_found if there is none.' },
])

export const MAX_OBJECTIVES = 5
const FIRST_OBJECTIVE_ROW = 68

const OBJECTIVES = section('objectives', ['suitability_report', 'fact_find', 'meeting_notes'], 'supporting', [
  { id: 'obj_approach', row: 63, label: 'Approach to capturing objectives?', kind: 'list', options: ['Generic', 'Freetext'], importance: 'minor', judgement: true, guidance: 'How the firm recorded the client\'s objectives. Generic when they are ticked or chosen from standard statements. Freetext when they are written out for this client.' },
  { id: 'obj_prioritised', row: 64, label: 'Has the adviser prioritised objectives?', kind: 'list', options: YES_NO, judgement: true, guidance: 'Yes only when a document clearly ranks the client\'s objectives, such as a number, a score or "high, medium, low" against each one. A plain list, or an empty priority box on a form, is No as inferred. For No, quote where the objectives are set out.' },
  ...Array.from({ length: MAX_OBJECTIVES }, (_, i): Spec[] => {
    const n = i + 1
    const row = FIRST_OBJECTIVE_ROW + i
    return [
      { id: `obj_${n}`, row, label: `Priority ${n} objective`, kind: 'text', importance: n <= 3 ? 'essential' : 'supporting', reader: 'objectives', column: { value: 'G', source: 'AG' }, guidance: '' },
      { id: `obj_${n}_amount`, row, label: `Priority ${n}: amount wanted`, kind: 'money', reader: 'objectives', column: { value: 'U', source: 'AG' }, guidance: '' },
      { id: `obj_${n}_date`, row, label: `Priority ${n}: date needed`, kind: 'date', reader: 'objectives', column: { value: 'Z', source: 'AG' }, guidance: '' },
    ]
  }).flat(),
  { id: 'obj_comments', row: 74, label: 'Additional comments', kind: 'text', reader: 'objectives', column: { value: 'G', source: null }, guidance: '' },
])

const SPENDING_SOURCES: DocumentType[] = ['fact_find', 'meeting_notes', 'suitability_report']
const COMMENTS_ROW = 115
const BASIS_HINT = 'This decides which rows of the sheet the amounts go in. It does not convert them, so change the amounts too if they need it.'

function spending(period: Period): Spec[] {
  const now = period === 'current'
  const id = (name: string) => `exp_${now ? 'cur' : 'ret'}_${name}`
  const when = now ? 'current' : 'retirement'
  const essential: Importance = now ? 'essential' : 'supporting'
  const common = { kind: 'money', reader: 'expenditure', period, guidance: '' } as const
  return [
    { id: id('basis'), row: 104, label: 'Captured monthly or annually?', kind: 'list', options: ['Monthly', 'Annually'], importance: essential, reader: 'expenditure', hint: BASIS_HINT, guidance: '' },
    { ...common, id: id('all'), row: COMMENTS_ROW, label: `Total for all ${when} spending`, importance: essential, commentLabel: `All ${when} spending, including discretionary` },
    { ...common, id: id('total'), row: 105, label: 'Stated total without discretionary spending, if no full breakdown', importance: essential, hint: 'If this is filled in, the sheet uses it instead of the breakdown.' },
    { ...common, id: id('basic'), row: 106, annualRow: 111, label: 'Basic cost of living' },
    { ...common, id: id('lifestyle'), row: 107, annualRow: 112, label: 'Lifestyle expenditure' },
    { ...common, id: id('discretionary'), row: 109, annualRow: 114, label: 'Discretionary / savings' },
  ]
}

const EXPENDITURE = section('expenditure', SPENDING_SOURCES, 'supporting', [
  { id: 'exp_captured', row: 101, label: 'Has the adviser captured detail on the client\'s expenditure plans in retirement?', kind: 'list', options: YES_NO, importance: 'essential', judgement: true, guidance: 'Yes when any document records what the client expects to spend or needs to live on in retirement. General hopes with no figure or spending plan are No.' },
  ...spending('current'),
  { id: 'exp_changes', row: COMMENTS_ROW, label: 'Planned changes to expenditure', kind: 'text', commentLabel: 'Planned changes', guidance: 'Any change to the client\'s spending the documents expect, with the amount and date where given, such as a loan ending. One or two sentences using the documents\' own facts. Return not_found if none are recorded.' },
])
const RETIREMENT = section('retirement', SPENDING_SOURCES, 'supporting', spending('retirement'))

const RISK = section('risk', ['risk_questionnaire', 'suitability_report'], 'supporting', [
  { id: 'risk_attitude', row: 80, label: 'Firm\'s description of client\'s attitude to investment risk (tolerance)', kind: 'name', renamedLabels: true, importance: 'essential', guidance: 'The risk level the firm gives the client, in the firm\'s own words, such as "Balanced" or "3 - Moderate". The Risk Profile Questionnaire comes first and the Suitability Report second. If they use different words for the same person, return each as its own value. When a document says one label is the old, former, current or new name for the other (for example "Moderate" in an earlier version is "Balanced" in the current one), put that in note, starting "Old or new name for", and quote the words that say so. For advice to two people, answer for the first-named person only: the partner\'s risk level is not another value.' },
  { id: 'risk_tool', row: 81, label: 'Did the firm use a tool to help assess attitude to risk?', kind: 'list', options: YES_NO, judgement: true, guidance: 'Yes if the documents say a risk profiling tool or questionnaire was used. No only if they say none was.' },
  { id: 'risk_tool_name', row: 82, label: 'Name of tool (attitude to risk)', kind: 'name', guidance: 'The tool\'s name, such as Dynamic Planner or Finalytics. Return not_found if none is named.' },
  { id: 'capacity', row: 85, label: 'Firm\'s description of client\'s ability to take investment risk (capacity)', kind: 'text', importance: 'essential', sources: ['suitability_report'], guidance: 'What the Suitability Report says about the client\'s capacity for loss or ability to take investment risk, in one or two sentences using the report\'s own words. Return not_found if it does not assess capacity.' },
  { id: 'capacity_tool', row: 86, label: 'Did the firm use a tool to help assess capacity for risk?', kind: 'list', options: YES_NO, judgement: true, guidance: 'Yes if the documents say a tool was used to assess capacity for loss. No only if they say none was.' },
  { id: 'capacity_tool_name', row: 87, label: 'Name of tool (capacity for risk)', kind: 'name', guidance: 'The tool\'s name, with the name of its capacity module if the document gives one, such as "RiskMap Profiler Capacity for Loss module". Return not_found if none is named.' },
  { id: 'partner_risk_attitude', row: 83, label: 'Partner: attitude to investment risk', kind: 'text', renamedLabels: true, about: 'partner', commentLabel: 'Attitude to risk', commentHeading: 'Partner:', commentCell: 'G74', importance: 'minor', guidance: 'The risk level the firm gives the client\'s PARTNER (the second-named person), in the firm\'s own words, such as "Balanced" or "3 - Moderate", followed by the score in brackets when a document gives one, such as "Balanced (score 4 of 7)". The Risk Profile Questionnaire comes first and the Suitability Report second. When a document says one label is the old or new name for the other, put that in note. Answer for the partner only, never for the first-named person.' },
  { id: 'partner_capacity', row: 89, label: 'Partner: capacity for loss', kind: 'text', about: 'partner', commentLabel: 'Capacity for loss', commentHeading: 'Partner:', commentCell: 'G74', importance: 'minor', sources: ['suitability_report'], guidance: 'What the Suitability Report says about the client\'s PARTNER\'s capacity for loss or ability to take investment risk, in one or two sentences using the report\'s own words. Answer for the partner only. Return not_found if it does not assess the partner\'s capacity.' },
])

const KNOWLEDGE = section('knowledge', ['suitability_report', 'fact_find'], 'supporting', [
  { id: 'knowledge', row: 95, label: 'Firm\'s assessment of the client\'s knowledge and experience', kind: 'text', importance: 'essential', column: { value: 'G', source: 'AG' }, guidance: 'What the firm records about the client\'s investment knowledge and experience, in one or two sentences using the documents\' own words. Do not add your own assessment. Return not_found if nothing is recorded.' },
  { id: 'partner_knowledge', row: 96, label: 'Partner: knowledge and experience', kind: 'text', about: 'partner', commentLabel: 'Knowledge and experience', commentHeading: 'Partner:', commentCell: 'G74', importance: 'minor', guidance: 'What the firm records about the client\'s PARTNER\'s (the second-named person\'s) investment knowledge and experience, in one or two sentences using the documents\' own words. Answer for the partner only. Do not add your own assessment. Return not_found if nothing is recorded.' },
])

const ANNUAL = 'Per year. If a document gives monthly figures, multiply by 12, mark the answer inferred and say so in reason. Use 0 only when a document says there is none.'
const FINANCE_SOURCES: DocumentType[] = ['fact_find', 'research', 'meeting_notes', 'suitability_report']

function financeFields(who: 'client' | 'partner'): FieldDef[] {
  const client = who === 'client'
  const owner = client ? 'the client' : 'the client\'s partner'
  const id = (name: string) => `${client ? 'fin' : 'pfin'}_${name}`
  const money = (name: string, row: number, label: string, guidance: string, importance?: Importance): Spec => ({
    id: id(name),
    row,
    label,
    kind: 'money',
    guidance: `${guidance} ${ANNUAL}`,
    ...(importance ? { importance } : {}),
  })
  const note = (name: string, row: number, label: string, guidance: string): Spec => ({ id: id(name), row, label, kind: 'text', importance: 'minor', guidance })
  const assets = (n: string, row: number, label: string, guidance: string): Spec => ({
    id: id(n),
    row,
    label,
    kind: 'money',
    importance: 'essential',
    ...(n === 'dc_pensions' ? {} : { datesConflict: true }),
    guidance: `${guidance} Use 0 only when a document says there is none. Do not include the main residence.`,
  })
  const specs: Spec[] = [
    money('salary', 121, 'Salary (p.a)', `Gross yearly salary of ${owner}, or self-employed profit.`, 'essential'),
    money('pension_income', 122, 'Pensions/investment income (p.a.)', `Gross yearly pension and investment income of ${owner} that is being paid now.`, 'essential'),
    money('other_income', 123, 'Other income (p.a)', `Any other gross yearly income of ${owner}, such as rental income, not counted elsewhere.`, 'essential'),
    ...(client ? [note('income_comments', 125, 'Additional comments (current income)', 'Anything about the client\'s income that the figures cannot show, such as a bonus or an income that is about to stop. One or two sentences. Return not_found if none.')] : []),
    money('state_pension', 128, 'Forecast state pension (p.a)', `The yearly state pension ${owner} is forecast to get, or gets.`),
    { id: id('state_pension_date'), row: 129, label: 'State pension date', kind: 'date', guidance: `The date ${owner} reaches state pension age, as a document gives it. Never work it out from an age.` },
    { id: id('state_pension_basis'), row: 130, label: 'State pension forecast, inferred or in payment?', kind: 'list', options: ['Forecast', 'Inferred', 'In payment'], judgement: true, foundWhen: { Forecast: /\bforecast\b/i }, guidance: 'Forecast if a state pension forecast is on file. In payment if it is already being paid. Inferred if the figure is an estimate with no forecast.' },
    money('secured_pension', 131, 'Other secured gross pension income (p.a)', `Gross yearly income ${owner} will get in retirement from secured sources, such as a final salary pension, excluding the state pension and the pension being advised on.`),
    money('asset_income', 135, 'Gross income from non-pension assets (p.a)', `Gross yearly income ${owner} gets from investments and property that are not pensions.`),
    money('benefits', 136, 'Gross income from state benefits (p.a)', `Gross yearly state benefits ${owner} receives.`),
    assets('dc_pensions', 140, 'Money purchase pensions (TV)', `Total value of ALL the money purchase (defined contribution) pensions of ${owner}: the ones being advised on AND the ones staying where they are, such as a current workplace scheme. Exclude final salary or defined benefit pensions. If a document states a total for these pensions, use it. Otherwise add every plan up, using its transfer value where one is given and its fund value where not, mark the answer inferred, and quote every plan. Never use only the transfers being recommended. A pensions table in the Fact Find lists the plans with their values: if plans are listed there, add them up rather than returning not_found. Return not_found only when no plan has a value in any document.`),
    assets('investments', 141, 'Investments (FV)', `Total fund value of the investments of ${owner}, outside pensions and cash.`),
    assets('cash', 142, 'Cash assets', `Total cash and savings of ${owner}.`),
    assets('property', 143, 'Property (ex main residence)', `Total value of property of ${owner} other than the home they live in.`),
    assets('other_assets', 144, 'Other assets', `Any other assets of ${owner}, such as business interests, not counted above.`),
    ...(client
      ? [
          note('assets_comments', 145, 'Additional comments (assets)', 'Anything about the client\'s assets that the figures cannot show, including the main residence (its value and who owns it) because the property figure leaves it out, and any change in a figure between documents. Two or three sentences. If any document gives a value for the main residence, always include it. Return not_found only if there is nothing to say.'),
          { id: 'fin_mortgage', row: 148, label: 'Outstanding mortgage', kind: 'money', importance: 'essential', guidance: 'The mortgage balance still owed, in pounds. Use 0 only when a document says there is no mortgage. Not a monthly payment.' } as Spec,
          { id: 'fin_mortgage_end', row: 149, label: 'Date of final payment (client age)', kind: 'date', guidance: 'The date the mortgage is due to be paid off, only when a document gives an exact day, month and year. "In 2041" is not a date.' } as Spec,
          { id: 'fin_secured_debt', row: 150, label: 'Other secured debt', kind: 'money', importance: 'essential', guidance: 'The balance of any other debt secured on an asset, such as a second mortgage. Use 0 only when a document says there is none. Not a monthly payment.' } as Spec,
          { id: 'fin_unsecured_debt', row: 151, label: 'Unsecured debts', kind: 'money', importance: 'essential', guidance: 'The total balance of unsecured debts, such as loans and credit cards. A monthly repayment is not a balance: if only repayments are given, return not_found and say so in reason. Use 0 only when a document says there are none.' } as Spec,
          note('debt_comments', 152, 'Additional comments (liabilities)', 'Anything about the client\'s debts that the figures cannot show, such as repayments with no balance given. One or two sentences. Return not_found if none.'),
        ]
      : []),
  ]
  const scoped = specs.map((s) => ({ ...s, guidance: s.guidance + onePerson(who) }))
  return section(client ? 'finances' : 'partner_finances', FINANCE_SOURCES, 'supporting', scoped)
}

const FINANCES = financeFields('client')
const PARTNER_FINANCES = financeFields('partner')

/** Existing products the advice moves money out of, one per column of the sheet. */
export const MAX_EXISTING = 5
export const EXISTING_COLUMNS = ['G', 'L', 'Q', 'V', 'AA']
export const EXISTING_COUNT_CELL = 'G157'
export const existingId = (slot: number, name: string) => `ex${slot}_${name}`

const EXISTING_SOURCES: DocumentType[] = ['suitability_report', 'research', 'illustration', 'fact_find']

const EXISTING_SPECS: { name: string; row: number; label: string; kind: FieldKind; guidance: string; options?: readonly string[]; allowOffList?: boolean; judgement?: boolean; importance?: Importance }[] = [
  { name: 'type', row: 160, label: 'Product type switched out of', kind: 'list', options: PRODUCT_TYPES, allowOffList: true, importance: 'essential', guidance: 'Match to the list. "P -" are pensions, "I -" are investments. A final salary or defined benefit scheme has no match, so use the document\'s own wording.' },
  { name: 'owner', row: 161, label: 'Product owner', kind: 'list', options: OWNER, guidance: 'Who owns the product being left.' },
  { name: 'provider', row: 162, label: 'Provider name switched away from', kind: 'name', importance: 'essential', guidance: 'The company that provides the product being left.' },
  { name: 'workplace', row: 163, label: 'Is this the client\'s current workplace scheme?', kind: 'list', options: YES_NO, guidance: 'Yes only if the product being left is the client\'s current employer\'s scheme, which they still pay into through work.' },
  { name: 'fund_value', row: 164, label: 'Fund value at date of advice', kind: 'money', importance: 'essential', guidance: 'The value of the product at the date of advice, in pounds.' },
  { name: 'transfer_value', row: 165, label: 'Transfer value', kind: 'money', importance: 'essential', guidance: 'The transfer value quoted by the provider, in pounds. It may differ from the fund value. For a product that is cashed in rather than transferred, such as Premium Bonds, there is no provider quote: use the amount being cashed in, mark the answer inferred and say so in reason.' },
  { name: 'ongoing', row: 166, label: 'Ongoing costs - Total (%)', kind: 'percent', guidance: 'The total yearly cost of the product being left, as a percentage. Never split or add figures yourself: if only separate costs are given, return not_found and say so in reason.' },
  { name: 'exit', row: 167, label: 'One off switch/exit costs (%)', kind: 'percent', guidance: 'The one-off charge for leaving the product, as a percentage. Use 0 only when a document says there is none.' },
  { name: 'guarantees', row: 168, label: 'Does the product contain guarantees or other benefits?', kind: 'list', options: YES_NO, judgement: true, guidance: 'Yes if the document records a guarantee or valuable benefit, such as a guaranteed annuity rate, protected tax-free cash, a guaranteed growth rate or a death benefit. No only if the documents say there are none.' },
  { name: 'benefits', row: 169, label: 'Additional comments on benefits/guarantees in ceding scheme', kind: 'text', importance: 'supporting', guidance: 'What the guarantees or benefits are, in one or two sentences using the document\'s own words. Return not_found if none are recorded.' },
  { name: 'into_type', row: 170, label: 'Product type switched in to', kind: 'list', options: PRODUCT_TYPES, allowOffList: true, guidance: 'The type of the new product this money is moved into, matched to the list.' },
  { name: 'into_provider', row: 171, label: 'Provider name switched to', kind: 'name', guidance: 'The provider of the new product this money is moved into.' },
]

export const EXISTING_COUNT_ID = 'existing_count'
export const existingSlotOf = (id: string) => Number(id.match(/^ex(\d)_/)?.[1]) || null

const EXISTING_COUNT: FieldDef = {
  id: EXISTING_COUNT_ID,
  section: 'existing',
  sources: EXISTING_SOURCES,
  importance: 'supporting',
  row: 157,
  label: 'Number of products switched out of',
  kind: 'count',
  guidance: 'Counted from the existing products listed below.',
  reader: 'existing',
  column: { value: 'G', source: null },
}

const EXISTING: FieldDef[] = Array.from({ length: MAX_EXISTING }, (_, i) =>
  EXISTING_SPECS.map(
    (s): FieldDef => ({
      id: existingId(i + 1, s.name),
      section: 'existing',
      sources: EXISTING_SOURCES,
      importance: s.importance ?? 'supporting',
      row: s.row,
      label: `Product ${i + 1}: ${s.label}`,
      kind: s.kind,
      guidance: s.guidance,
      options: s.options,
      allowOffList: s.allowOffList,
      judgement: s.judgement,
      reader: 'existing',
      column: { value: EXISTING_COLUMNS[i], source: 'AG' },
    }),
  ),
).flat()

export const CASE_FIELDS: FieldDef[] = [
  ...FIRM,
  ...ADVICE,
  ...CLIENT,
  ...PARTNER,
  ...OBJECTIVES,
  ...RISK,
  ...KNOWLEDGE,
  ...EXPENDITURE,
  ...RETIREMENT,
  ...FINANCES,
  ...PARTNER_FINANCES,
  EXISTING_COUNT,
  ...EXISTING,
]
export const PRODUCT_FIELDS: FieldDef[] = PRODUCTS
export const FIELD_BY_ID = new Map([...CASE_FIELDS, ...PRODUCT_FIELDS].map((f) => [f.id, f]))

export const SECTION_TITLE: Record<SectionId, string> = {
  firm: 'Firm and adviser',
  advice: 'Advice details',
  client: '1. Client facts',
  partner: '1. Partner facts',
  objectives: '2. Objectives',
  risk: '3. Risk profile',
  knowledge: '4. Knowledge and experience',
  expenditure: '5. Current expenditure',
  retirement: '5. Retirement expenditure',
  finances: '6. Financial situation',
  partner_finances: '6. Partner financial situation',
  existing: '7. Existing products',
  product: '8. Recommended products',
}

/** Questions that only apply when another answer is "Yes". */
export const CASE_DEPENDS_ON: Record<string, string> = {
  risk_tool_name: 'risk_tool',
  capacity_tool_name: 'capacity_tool',
  fin_mortgage_end: 'fin_mortgage',
}

/** Questions that only apply when another answer is "Yes". */
export const DEPENDS_ON: Record<string, string> = {
  p_platform: 'p_on_platform',
  p_platform_initial: 'p_on_platform',
  p_platform_ongoing: 'p_on_platform',
  p_dim_name: 'p_dim',
  p_dim_initial: 'p_dim',
  p_dim_ongoing: 'p_dim',
  p_nmpi_name: 'p_nmpi',
  p_nmpi_provider: 'p_nmpi',
  p_nmpi_notes: 'p_nmpi',
}

export const MAX_PRODUCTS = 5

export const productKey = (fieldId: string, productId: string) => `${fieldId}@${productId}`

export function fieldForKey(key: string): FieldDef | undefined {
  return FIELD_BY_ID.get(key.split('@')[0])
}
