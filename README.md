# Health Check-in App (hand-off for Claude Code)

A simple phone app for logging blood pressure, bowel movements, food, symptoms, and water, reviewing past days, and sending the data to a doctor or to yourself. It asks for the person's first name on first open and greets them by it; the name stays on the phone.

**Who it's for:** someone who is new to technology. Every choice should favor clarity over features:

- Big tap targets (buttons are at least 56px tall).
- Large text (body 17–18px, titles 30px).
- One task per screen.
- Plain words, no jargon.
- Never rely on color alone to carry meaning.

The approved designs are in `mockups/`. Open `mockups/index.html` to browse them. **Match them closely**: layout, wording, colors, and order. They are static HTML mockups, so all behavior described below still needs to be built.

## Suggested stack (not decided yet; confirm with Katie)

- **Progressive web app.** It installs to the home screen from a link, with no app store.
- **Data stored on the device** in IndexedDB. Health data stays private, and no account is needed.
- **Exports built on the device:**
  - PDF via a client-side PDF library.
  - .xlsx via SheetJS or ExcelJS.
  - CSV.
- **Sharing:** the Web Share API with files, so "Email it" opens the email app with the files already attached. A `mailto:` link can't attach files. Fall back to download when sharing files isn't supported.
- **Backup:** because data lives on one phone, plan an export/backup path, and talk to Katie about it.

## Design tokens (from the mockups)

| Token | Value | Use |
|---|---|---|
| Font | Atkinson Hyperlegible 400/700 | everything |
| Background | `#F4F2EC` | page |
| Card | `#FFFFFF`, border `#E2DED3` | cards |
| Text | `#1C1C1A` / secondary `#4A4943` | |
| Primary | `#1F56B3` (hover `#163F85`) | main buttons, links, today |
| Warning | fill `#FBE7CF`, border `#D9730D` | missing data, alerts |
| Input borders | `#8A877C`; disabled `#D6D3CA` / `#B5B2A8` | |

Screens are designed at 430px wide (phone).

**Writing style:**
- Use the Oxford comma.
- Short dates look like "Fri 11/27"; full dates are MM/DD/YYYY.

## Screens

| Mockup | What it does |
|---|---|
| `Home.html` | Greeting ("Hi" plus the name typed in on first open; until then a "What's your name?" card shows above the buttons, and "Change my name" sits at the bottom) and date, then four big buttons: Blood pressure check-in (shows whether the evening reading is still due), Log a bowel movement, Log food, and How are you feeling?. Below them: a water counter with − / + and a "Change day" link, a **Today so far** list where tapping an entry edits it, **Review my day**, and **Send data**. |
| `BPCheckin.html` | Top number, bottom number, and pulse; "Did the screen show AFib?" Yes/No; "Irregular heartbeat (IR)?" Yes/No; how many readings it took (1, 2, 3, or Many); **Finger monitor** (optional: pulse, O2 %, and PI %, with a hint that a PI under 0.4 means a weak reading); notes; Save. "Didn't take a reading?" offers Hunting, Forgot, or Skipped. Session is AM or PM, and the date can be changed. A mini-log of today's entries sits at the bottom, each with an Edit link. |
| `StoolLog.html` | Bristol type 1–7 with descriptions; color (Brown, Green, Yellow, Pale or clay, Black, or Red or maroon); Any blood? (None, Streaks on paper, Mixed in, or Black and sticky (tar)); optional description; Save; mini-log. |
| `FoodLog.html` | Meal type, what they had (free text), and tags: Dairy, Greasy or fried, Spicy, Sugar-free or diet, Sweet drinks or juice, Big meal, Caffeine, Alcohol, and Grapefruit. Then Save and the mini-log. |
| `FoodEdit.html` | The same form, filled in, with Save changes and Delete. Use this pattern for editing **every** entry type. |
| `SymptomLog.html` | Nine symptoms; each one tapped reveals How bad? (Mild, Moderate, or Severe). Then "Anything else?", Save, **I feel fine today**, a box saying when to call 911, and the mini-log. **The screen always opens with nothing checked.** |
| `SymptomConfirm.html` | If "I feel fine today" is tapped after checking symptoms, ask before clearing them. |
| `SymptomEdit.html` | Edit a saved symptom entry. |
| `WaterEarlier.html` | Change the water count for an earlier day. |
| `DailyReview.html` | **My day.** ‹ › step one day at a time (› is disabled on today). The date button opens the calendar. Summary tiles; a banner when the evening BP reading is missing; every entry is tappable to edit; "Add something I missed"; overall day rating Good, Okay, or Rough; and "Day looks right". |
| `DailyReviewMissing.html` | A past day with **no symptom check-in**: a warning banner with an "Add now" button. |
| `DayPicker.html` | Month calendar. Days with something missing (a BP reading or a symptom check-in) are shown in orange with a dot; today is blue; future days are disabled. A count of missing days and a "Go to today" button sit below. |
| `SendToDoctor.html` | **Send my data.** Date range; what to include (BP and pulse, bowel movements, food, and symptoms, all checked by default); file types (PDF, Excel, and CSV, all checked by default); email address with "Remember this address"; **Email it** (share sheet) or Download instead. The email can be their own, so don't say "doctor". |
| `MyNumbers.html` | Averages, charts, and "Patterns we noticed". **Not linked from anywhere right now.** Katie hasn't decided whether to keep it, link it from My day, or use it as her own view. Ask before building it. |

**Every entry screen** has a date/time that can be changed, so past days can be logged or fixed.

**Removed on purpose; don't add back:**
- Anything about pills or diarrhea pills.
- "Say it instead" voice input.
- The single all-in-one check-in form.

## Data model (starting point)

All entries carry `id`, `date` (YYYY-MM-DD), `time`, `createdAt`, and `updatedAt`.

- **bp:**
  - `session` (AM or PM), `systolic`, `diastolic`, `pulse`.
  - `afib` (bool), `ir` (bool), `readings` (1, 2, 3, or "many").
  - `fingerPulse?`, `o2?`, `pi?`, `notes?`.
  - `status` (taken, hunting, forgot, or skipped).
- **stool:** `bristol` (1–7, enforced), `color`, `blood`, `description?`.
- **food:** `meal`, `text`, `tags[]`.
- **symptoms:** `items[]` of `{name, severity: mild|moderate|severe}`, `other?`, and `feltFine` (bool).
- **water:** `{date, glasses}`.
- **dayReview:** `{date, rating: good|okay|rough, confirmed}`.
- **settings:** `{name?, rememberedEmail?}`.

**Missing-day rules (used by the calendar and the banners):**
- A past day is "missing something" when it has no PM BP entry of any status, or no symptoms entry (feeling fine counts as an entry).
- Today is only flagged once the evening is over (10 PM).

## Patterns ("My numbers"), if built

These compare groups only when there's enough data, and they label results honestly. The four labels are "Likely pattern", "Worth watching", "No real difference", and "Too early to tell". Show the number of readings each label is based on.

The current examples use:
- AFib vs. non-AFib pulse (Welch's t-test plus Mann-Whitney).
- AM vs. PM systolic.
- Food tags vs. loose stools (Bristol 6–7) within the next ~24 hours, once there are about 2 weeks of meals.

Always add: "These are patterns in your log, not a diagnosis."

## Existing spreadsheet (for importing history)

The existing log is an Excel-style sheet. Its columns are:

| Columns | Group | Fields |
|---|---|---|
| A–E | Reading info | Date, Session, Time, Status, Notes |
| F–L | BP & heart | Systolic, Diastolic, Pulse, # Readings Avg'd, AFib, Retries, IR |
| M–P | Stool | Stool Type, 2nd Stool Type, Stool Description, Diarrhea Pill |
| Q–S | Finger monitor | Finger Pulse, PI %, O2 % |

When importing, ignore the Diarrhea Pill column, and split rows into bp and stool entries. The Excel export should produce one tab per entry type.

## Open questions for Katie

1. Should we use the PWA stack above or something else?
2. What should happen to the My numbers screen?
3. How should backups work if the phone is lost?
4. Should the finger monitor labels be centered like the cuff labels?

## Running the app (for development)

```bash
npm install
npm run dev        # open the printed link; add #/kit to see the building blocks
npm test           # unit tests
npm run e2e        # browser tests of each screen (Playwright)
npm run build      # type check and build into dist/
```

### Where things are

| Folder | What's in it |
|---|---|
| `src/db/` | Data types, checks before saving, and IndexedDB storage (`repo.ts` is what screens call). `backup.ts` saves and loads backup files. |
| `src/lib/` | Date helpers (always local time, never UTC) and the missing-day rules. |
| `src/components/` | Shared screen parts: choice buttons, number boxes, banners, mini-log, dialog, and toast. |
| `src/components/entry.tsx` | What every entry screen shares: date and time box, saving, deleting, and the "Earlier today" list. |
| `src/screens/` | One file per screen. `Kit.tsx` is a dev-only page and is left out of the build. |
| `src/export/` | The files Send my data makes: PDF report, Excel spreadsheet, and CSV, plus the share and download code. Loaded only when data is sent. |
| `e2e/` | Browser tests. The clock is fixed to Fri 11/27/2026 so dates are predictable. |
| `src/styles/app.css` | Design tokens and styles from the mockups. |

## Putting it online (GitHub Pages)

`.github/workflows/deploy.yml` runs the unit tests, builds the app, and publishes it with GitHub Pages each time `main` changes. It can also be started by hand from the Actions tab ("Deploy to GitHub Pages", then "Run workflow").

One-time setup, in the repository's **Settings > Pages**: under "Build and deployment", set **Source** to **GitHub Actions**.

- The address will be `https://<owner>.github.io/<repository name>/`, for example `https://kniner.github.io/health-checkin/`.
- A private repository can only use Pages on a paid GitHub plan. On a free plan, the repository must be public. That makes the code public, never anyone's health data, which stays on their phone.
- After each update, the app on the phone updates itself the next time it's opened, and asks for a backup after the next entry.
