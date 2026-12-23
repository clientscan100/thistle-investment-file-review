# FileTrace handover

Written 23 Dec 2026. Repo `clientscan100/thistle-investment-file-review`, live at www.filetrace.co.uk, own Supabase project `zhwtguivkfuxemeijaex`.

## 1. Current state

- **Works:** sign-in (Microsoft SSO tenant gate), company and team users, clients, projects, cases, document upload and reading, results review, and the IAAT workbook (stages 1 to 3: advice details, client and partner facts, products, objectives, expenditure, risk profile, existing products) with Excel download.
- **Merged:** all recent PRs (#42 to #49 checked); `main` is `19ba691` (PR #49, Sonnet 5.6). Migrations 001 to 012 are applied live. No pending migration.
- **Open PRs:** none. Left over: a local branch `v0/iaat-accuracy-fixes` (already merged as #48) and stale tracking refs.
- **Not done:** IAAT summary tab; accuracy measured against hand-completed cases (none exist yet).
- **Deploy:** Vercel checks passed on #49. Production deploy was expected automatically; not confirmed in this chat.

## 2. Decisions and why

- **Digital PDF pages are read from the PDF text layer.** The AI only groups numbered lines into sections and labels them (`lib/documents/extract-pdf.ts`, `lib/documents/vision.ts` `readSections`). It never writes the text, so it cannot misread a number. Lines the AI skips are kept as an "other" block. Only image-only pages are read by the AI as pictures.
- **Checks do not trust the model.** `lib/documents/verify.ts` compares words and numbers both ways against the PDF text layer (or the Word XML). Tables with cells not found in the page text are marked as a mismatch.
- **No confidence percentages in the UI.** The model's own score is not shown anywhere in `app/` or `components/`. The model is still asked for a 0 to 1 score and it is stored (`lib/documents/vision.ts`). It is self-rated, so the deterministic checks above are what a reviewer should rely on.
- **Redaction.** The reader lists redacted or masked text as a gap of kind "masked" (`lib/documents/report.ts`). Masked text is not counted as unread (`lib/iaat/sources.ts`). A redacted name or date of birth is returned as "unreadable", never guessed (`lib/iaat/fields.ts`), and a lone initial is not accepted as a name (`lib/iaat/values.ts`).
- **IAAT answers.** Each answer carries a quote that must exist on the cited page (`lib/iaat/quotes.ts`) and a status: found, worked out, conflict, not found, unreadable. Itemised spending is added up in code, not by the model (`lib/iaat/expenditure.ts`).
- **Model: `anthropic/claude-sonnet-5.6`**, set once in `lib/ai/gateway.ts`, EU region pinned. Document reading has thinking off; IAAT questions use `effort: medium`. No temperature is set. Sonnet 5.6 costs the same as Sonnet 5 ($2 in, $10 out per million tokens).
- **Latest test (Pritchard case, one run each):**

| | Sonnet 5 | 5.6 first run | 5.6 after rule fixes |
|---|---|---|---|
| Conflicts | 1 | 2 | 1 |
| Not found | 10 | 15 | 10 |
| Found | 122 | 134 | 131 |

  The first 5.6 run listed David's £41,000 Northgate savings as a product switched out of, and flagged £2,759 against £2,750 retirement spending as a conflict. Both were fixed in `lib/iaat/existing.ts` and `lib/iaat/expenditure.ts` and are merged in #49. Document readings on 5.6 matched Sonnet 5 within 2%. On 5.6 the three reads took 24 s and the IAAT 56 s. Cost per run was not measured.

## 3. Known bugs and open issues

- **Run-to-run variance.** "Found" went 129, 120, 122 across three runs on Sonnet 5. 5.6 has been run once after the fixes. `lib/iaat/ask.ts`.
- **Temperature not set** in `lib/iaat/ask.ts` and `lib/documents/vision.ts`. Untested at 0.
- **Second reader is the same model and settings**, so it misses consistent mistakes. `lib/iaat/ask.ts`, `lib/iaat/expenditure.ts`.
- **"Switched out of" rule is one prompt sentence** (`lib/iaat/existing.ts`). A report that words a partial cash-in differently could still be misread.
- **Not rechecked against the key:** the 10 "not found" answers, SIPP regular contribution (key says £0), firm name without "Ltd", capacity-for-loss tool name (now "worked out", not "found").
- **Existing documents keep their old readings** until re-read. Only new uploads and "Fill in again" use 5.6.
- **No unit tests.** The only checks are `pnpm typecheck` and the two Pritchard scripts in section 4, which need a running dev server and call the live database.
- **Product naming varies between runs.** The SIPP came back as `...-sipp-david` in one run and `...-sipp` in another. The test accepts both; the app output differs. IDs are built from the product name in `lib/iaat/run.ts`.
- **Thistle answered the three template questions (23 Dec):** KYC = Fact Find last updated, labelled "Date of last fact find at time of advice"; a separate "Date of last meeting note at time of advice" field sits in new row 21 (every row from 21 down moved down by one, so G104 is now G105 and G179 is now G180); all-in spending goes on its own line in the comments (row 115, never row 105); the product lists are fine. Template: `lib/iaat/template.xlsx`, `lib/iaat/workbook.ts`.
- **Unconfirmed:** the label "Investment Advice Assessment (IAAT)" is not confirmed by Thistle. Azure sign-in being enabled in this Supabase project is not confirmed in this chat.
- **Demo video** still shows old wording (`public/video/filetrace-demo.mp4`).
- **Dev gotcha:** a Turbopack "[Server HMR] resubscribing" fault causes endless refreshes and can hit the Supabase sign-in limit (429). Restart `web` and clear cookies.

## 4. Acceptance tests

The test is the made-up **Pritchard** case. Everything is in `tests/fixtures/pritchard/`: the three PDFs (Fact Find, Attitude to Risk Questionnaire, Suitability Report), the corrected answer key (`Pritchard - IAAT answer key.md`, by sheet row), the traps sheet (`Pritchard - Test scenario and traps.pdf`, written before the Premium Bonds correction, so it lists two existing products where the key lists three), `expected.json` (217 expected fields by field ID) and `baseline.json`. All data is invented; no real client data.

Both scripts need the dev server running, `SUPABASE_SERVICE_ROLE_KEY` in `.env.development.local`, and a case holding exactly those three PDFs (`IAAT_TEST_CASE_ID`, `IAAT_TEST_USER_ID` override the defaults). They write to the live Supabase project, so run them only against the local dev server.
- `pnpm test:read` (`scripts/retest.mjs`): re-reads the three PDFs in parallel and prints status, characters and gaps. Exits 1 if any document is not "done". Run it before `test:iaat`.
- `pnpm test:iaat` (`scripts/retest-iaat.mjs`): runs the IAAT, then prints match / mismatch / not found per field and totals. Exits 1 if a field listed in `baseline.json` now mismatches. A field that matched and is now "not found" is a warning only. `--compare-only <file>` compares a saved result without a run; `--write-baseline` records the current matches.
- Baseline (23 Dec, Sonnet 5.6): **215 match, 1 mismatch, 1 not found** of 217. Mismatch: `fin_debt_comments` (key expects the £415 car loan note). Not found: `ex3_transfer_value` (£10,000 NS&I).
- A product can come back named by owner (`...-sipp-david`). The compare accepts that suffix.

Also expected on the current build (reference values from earlier runs, not formal thresholds):
- Exactly 1 conflict: cash £46,000 against £45,200.
- Not found 10 or fewer; found about 131 (Sonnet 5 was 122).
- KYC 15/09/2026; insistent client "No"; initial charge £3,403; SIPP lump sum £140,150.
- David's DC pension total £179,400; Susan's £12,400.
- Retirement spending £2,759 a month, no conflict with £2,750.
- Existing products include Susan's £10,000 Premium Bonds; David's Northgate savings is not listed; retained pensions are not listed as switched out.
- Adviser Eleanor Marsh (not the paraplanner); risk level Balanced.

Also run `pnpm typecheck`.

## 5. Next tasks, in priority order

1. Run `pnpm test:iaat` 2 to 3 more times on 5.6; record variance, token cost and time per run. Do not change `baseline.json` until the spread is known.
2. Test temperature 0 on IAAT questions, then Opus 5.6 on pension and expenditure questions only, using `pnpm test:iaat` to compare.
3. Look at the two misses (`fin_debt_comments`, `ex3_transfer_value`) and decide whether the key or the code is wrong.
4. Get Thistle's answers to the 3 template questions; adjust assumptions if they differ.
5. Collect 10 to 15 hand-completed real cases and measure accuracy.
6. Build the IAAT summary tab.
7. Housekeeping: delete leftover local branch and tracking refs; confirm Azure sign-in; re-render the demo video.
