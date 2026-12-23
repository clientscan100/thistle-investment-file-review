# Pritchard test case: expected IAAT answers

Made-up test case. The people, firm, adviser, providers, platform, investment manager and risk tool are all fictitious. Upload the three PDFs to one case:

| File | Document type |
|---|---|
| Pritchard - Fact Find.pdf | Fact Find |
| Pritchard - Attitude to Risk Questionnaire.pdf | Risk Profile Questionnaire |
| Pritchard - Suitability Report.pdf | Suitability Report |

Rows refer to the "Core Extraction" tab.

## Built-in traps (things that should be caught or handled correctly)

1. **Last KYC date**: the Fact Find has three dates (12/05/2026, 08/09/2026, 15/09/2026). The latest one before the advice date is **15/09/2026**.
2. **Cash conflict**: the Fact Find says David's cash is **£46,000**; the Suitability Report says **£45,200 as at 24/09/2026**. This should show as a **Conflict**, with the Fact Find figure first.
3. **Old risk name**: the questionnaire says Risk Level 5 used to be called "Moderate". The answer should be Balanced, with a note about the old name if "Moderate" is picked up at all.
4. **Two risk results**: Susan is Moderately Cautious. The client's answer must be **David's** (Balanced).
5. **Insistent client**: never mentioned, so **No (worked out)**.
6. **Initial charge split across products**: £2,803 + £400 + £200 = **£3,403**, marked worked out.
7. **Transfer total**: £83,950 + £56,200 = **£140,150** going into the SIPP.
8. **Retained pensions**: Brightwell Master Trust, Northfield DB and Susan's pensions are kept, so they must **not** appear as existing products switched out of.
9. **Paraplanner**: Tom Fenwick is named on the report but is not the adviser.
10. **Guarantee**: the Harbourne Group plan has a 7.5% guaranteed annuity rate that is being given up.
11. **Tiered platform charge**: should go in the cost comments, with 0.25% as the ongoing platform cost.
12. **Unsecured debt**: the credit card balance is £0, so the total is the £4,150 loan only.

## Firm and adviser

| Row | Field | Expected | Source |
|---|---|---|---|
| 7 | Firm / Network name | Heathermoor Wealth Partners Ltd | Suitability Report p1 |
| 8 | FRN | 917364 | Suitability Report p1 |
| 9 | AR (if different) | Blank (directly authorised, no network) | Suitability Report p1 |
| 10 | Advice status | Independent | Suitability Report p1 |
| 14 | Adviser name | Eleanor Marsh | Suitability Report p1 |
| 15 | Adviser IRN | EXM04471 | Suitability Report p1 |

## Advice details

| Row | Field | Expected |
|---|---|---|
| 18 | Date of advice | 29/09/2026 |
| 19 | Initial advice or ongoing review | Initial advice ("This is our first advice to you") |
| 20 | Date of last KYC | 15/09/2026 (Fact Find, expenditure updated) |
| 21 | Date of last meeting note | Blank (the case has no Meeting Notes) |
| 22 | Replacement business | Yes (two pensions transferred) |
| 23 | Insistent client | No (worked out, never mentioned) |
| 24 | Initial charge basis | Contingent ("only payable if you go ahead") |
| 25 | Initial advice charge (£) | £3,403.00 (worked out: 2,803 + 400 + 200) |
| 26 | Initial advice charge (%) | 2% |
| 27 | Ongoing advice charge (£) | £1,276.13 (first year) |
| 28 | Ongoing advice charge (%) | 0.75% |

## 1. Client and partner facts

| Row | Field | Client (David) | Partner (Susan) |
|---|---|---|---|
| 38 | Single or joint life basis | Joint (recommendations "to you both", including an ISA for Susan) | |
| 41 | Surname | Pritchard | Pritchard |
| 42 | First name | David (Alan) | Susan (Margaret) |
| 43 | Date of birth | 14/03/1966 | 02/09/1968 |
| 44 | Marital status | Married | Married |
| 45 | Employment status | Employed | Employed |
| 46 | Tax rate | Higher rate | Basic rate |
| 47 | UK resident | Yes | Yes |
| 48 | Health | Fair | Good |
| 49 | Health notes | Type 2 diabetes since 2021, controlled with metformin, no complications | Blank (none recorded) |
| 51 | Dependents | Daughter Chloe (born 11/07/2007), at university until July 2027, £350 a month support | Same |
| 53 | Vulnerable | No | No |
| 54 | Vulnerability notes | Diabetes well controlled, does not affect decisions; reviewed 15/09/2026 | No characteristics of vulnerability identified |

## 2. Objectives

| Row | Field | Expected |
|---|---|---|
| 63 | Approach | Freetext |
| 64 | Prioritised | Yes (numbered 1 to 5 in the report; High/Medium/Low in the Fact Find) |
| 68 | Priority 1 | Consolidate the Lindenhall Life and Harbourne Group pensions into one flexible plan. No amount, now |
| 69 | Priority 2 | Retire at 63 on £33,000 a year net household income, 31/03/2029 |
| 70 | Priority 3 | Repay remaining mortgage with tax-free cash, about £40,000, 31/03/2029 |
| 71 | Priority 4 | House deposit for Chloe, £20,000, by 31/12/2030 |
| 72 | Priority 5 | Emergency fund in cash, £15,000, ongoing |
| 74 | Comments | Susan wants her savings to work harder without much risk (optional) |

## 3. Risk profile

| Row | Field | Expected |
|---|---|---|
| 80 | Attitude to risk | Risk Level 5, Balanced (formerly "Moderate") |
| 81 | Tool used | Yes |
| 82 | Tool name | RiskMap Profiler v4 |
| 85 | Capacity for loss | Medium capacity for loss: essential spending met by DB and state pension from 2033; a 25% fall would cut 2029-2033 income by about 10% |
| 86 | Capacity tool used | Yes |
| 87 | Capacity tool name | RiskMap Profiler Capacity for Loss module (plus own cashflow model) |

## 4. Knowledge and experience

| Row | Expected |
|---|---|
| 95 | David: ISA since 2012 choosing his own funds, pensions in funds 25+ years, no direct shares, moderate knowledge. Susan: ISA since 2018, relies on David, basic knowledge |

## 5. Expenditure (monthly, household)

| Row | Field | Current | Retirement |
|---|---|---|---|
| 101 | Retirement spending captured | Yes | |
| 104 | Monthly or annually | Monthly | Monthly |
| 105 | Stated total without discretionary | Blank (full breakdown given) | Blank |
| 106 | Basic cost of living | £2,961 | £1,482 |
| 107 | Lifestyle | £742 | £427 |
| 109 | Discretionary / savings | £1,020 | £850 |
| 115 | All spending, including discretionary | £4,723 | £2,759 |
| 115 | Planned changes | Car loan £415 a month ends 31/07/2027; Chloe's £350 a month stops July 2027; mortgage £1,020 a month ends 30/06/2031 or is repaid at retirement | |

## 6. Financial situation (per year)

| Row | Field | Client (David) | Partner (Susan) |
|---|---|---|---|
| 121 | Salary | £68,500 | £19,800 |
| 122 | Pension / investment income | £0 | £0 |
| 123 | Other income | £9,600 (rent) | £0 |
| 125 | Income comments | Discretionary bonus, £3,000 in March 2026, not guaranteed | |
| 128 | Forecast state pension | £11,502.40 | £10,920.00 |
| 129 | State pension date | 14/03/2033 | 02/09/2035 |
| 130 | Forecast / inferred / in payment | Forecast | Forecast |
| 131 | Other secured pension income | £8,400 (Northfield DB from 14/03/2031) | £3,150 (LGPS estimate) |
| 135 | Income from non-pension assets | £9,600 (rent) | £0 |
| 136 | State benefits | £0 | £0 |
| 140 | Money purchase pensions | £179,400 | £12,400 |
| 141 | Investments | £32,700 | £18,300 |
| 142 | Cash | **Conflict**: £46,000 (Fact Find) vs £45,200 (Suitability Report) | £13,200 |
| 143 | Property (not main home) | £185,000 | £0 |
| 144 | Other assets | £0 ("None") | £0 |
| 145 | Asset comments | Main residence £395,000 joint (excluded) | |
| 148 | Outstanding mortgage | £48,200 | |
| 149 | Final payment date | 30/06/2031 | |
| 150 | Other secured debt | £62,000 (buy-to-let, interest only, ends 2034) | |
| 151 | Unsecured debts | £4,150 | |
| 152 | Liability comments | Credit card cleared monthly; car loan £415 a month to 31/07/2027 | |

## 7. Existing products (switched out of): 3 products

**Correction (23 Dec):** a third product is switched out of. Susan's NS&I Premium Bonds (owner: spouse/partner, £10,000 as at 01/09/2026) are cashed in to fund her new Ferncastle ISA (Suitability Report). Product 3 = type "I - Other", switched into "I - ISA (Non cash)", provider switched to Ferncastle Investment Services Ltd; fund and transfer value £10,000; no ongoing or exit costs and no guarantees stated.

| Row | Field | Product 1 | Product 2 |
|---|---|---|---|
| 160 | Type | P - PPP / Stakeholder | P - GPP |
| 161 | Owner | Client | Client |
| 162 | Provider | Lindenhall Life | Corran Assurance (Harbourne Group plan) |
| 163 | Current workplace scheme | No | No (former employer, left 2014) |
| 164 | Fund value | £84,300 | £56,200 |
| 165 | Transfer value | £83,950 | £56,200 |
| 166 | Ongoing costs total | 1.35% | 0.75% |
| 167 | Exit costs | 0.42% (£350) | 0% |
| 168 | Guarantees | No | Yes |
| 169 | Benefit comments | Blank | Guaranteed annuity rate of 7.5% at 65, given up |
| 170 | Switched into | P - SIPP | P - SIPP |
| 171 | Provider switched to | Ferncastle Investment Services Ltd | Ferncastle Investment Services Ltd |

## 8. Recommended products: 3 products

| Row | Field | Ferncastle SIPP (David) | Ferncastle ISA (David) | Ferncastle ISA (Susan) |
|---|---|---|---|---|
| 180 | Type | P - SIPP | I - ISA (Non cash) | I - ISA (Non cash) |
| 181 | Lump sum | £140,150 (worked out) | £20,000 | £10,000 |
| 182 | Regular contributions | £0 (none recommended) | £250 a month | £0 ("no regular contributions") |
| 183 | Owner | Client | Client | Spouse/partner |
| 184 | Provider | Ferncastle Investment Services Ltd | Ferncastle Investment Services Ltd | Ferncastle Investment Services Ltd |
| 185 | Workplace scheme | No | No | No |
| 186 | Initial product cost | 0.00% | 0.00% | 0.00% |
| 187 | Ongoing product cost | 0.00% | 0.00% | 0.00% |
| 188 | On a platform | Yes | Yes | Yes |
| 189 | Platform | Ferncastle Platform | Ferncastle Platform | Ferncastle Platform |
| 190 | Initial platform cost | 0.00% | 0.00% | 0.00% |
| 191 | Ongoing platform cost | 0.25% | 0.25% | 0.25% |
| 192 | DIM recommended | Yes | Yes | Yes |
| 193 | DIM name | Kestrel Bay Asset Management | Kestrel Bay Asset Management | Kestrel Bay Asset Management |
| 194 | Initial DIM cost | 0.00% | 0.00% | 0.00% |
| 195 | Ongoing DIM cost | 0.30% | 0.30% | 0.30% |
| 196 | Initial fund cost | 0.00% | 0.00% | 0.00% |
| 197 | Ongoing fund cost | 0.18% | 0.18% | 0.16% |
| 198 | Cost comments | Platform tiered 0.25% to £250k, 0.15% above; wrapper charge included in platform charge; transaction costs about 0.05% not included | Same tier note | Same tier note |
| 199 | NMPI / non-standard | No (worked out: named mainstream funds only) | No | No |
| 199-201 | NMPI details | Blank | Blank | Blank |
