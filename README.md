# Trip Split

A local-first bill splitter for trips and shared households. One HTML file,
no build step, served from GitHub Pages; your data lives in a Google Sheet you
own, behind a small Google Apps Script backend.

**Live app:** https://vlui93.github.io/trip-split/ — it opens on a Connect
screen, because it needs your own backend before it has anything to show.

## Features

- **Projects.** Keep a trip separate from everyday spending. A project with a
  date range opens automatically while you are inside those dates.
- **Splits.** Equal, exact amounts, percentages, or itemised line items with
  tax and tip shared in proportion to what each person ordered.
- **Currencies.** Any three-letter currency. Rates are fetched daily, and every
  expense keeps the rate it was saved with. You can override it per expense.
- **Settle up.** Works out the fewest transfers that clear every balance.
- **What makes up a balance.** Tap anyone's balance to see the transactions
  still outstanding since they were last square, and their share of each.
- **Recurring.** Expenses and transfers that repeat weekly, fortnightly,
  monthly, quarterly or yearly.
- **Receipt scanning and plain-English entry** (optional). Photograph a bill or
  describe it, and the form fills itself in for you to check.
- **Offline-first.** Every change is saved on the phone first and synced when a
  connection is available.
- Installs to the iOS home screen and runs full-screen.

## How it works

```
iPhone (index.html) ──HTTPS──▶ Apps Script web app ──▶ Google Sheet
      │                               │
  localStorage + write queue     optional: Gemini / Claude API
```

The app keeps a full copy of the data on the phone and never waits on the
network. Changes go into a queue that flushes to the backend when it is
reachable, then the phone pulls the latest state. Each phone works fully
offline, and the Sheet is the shared record.

## Setup

### 1. Create the Sheet and the script

Create the script **from inside the Sheet**. Starting at script.google.com
makes a standalone script with no Sheet attached (`useSheet(id)` can recover
one, see below).

1. Open <https://sheets.new> and give the spreadsheet a name.
2. Choose **Extensions → Apps Script**, delete the placeholder code, paste in
   all of [`Code.gs`](Code.gs). Then add a second script file (**+ → Script**),
   name it `shared`, paste in all of [`shared.js`](shared.js), and save. The
   app loads the same `shared.js`, so the two always split a bill the same way.
3. In the function dropdown, **select `setup` explicitly**, then click **Run**.
   The dropdown defaults to the first function in the file, so check it.
4. Approve the authorization prompt. Google shows *"Google hasn't verified this
   app"* for any personal script that makes web requests. Choose **Advanced →
   Go to (project) → Allow**.

`setup()` creates the tabs, a starting project and a starting currency (AUD),
and generates an API token. The token is printed in the execution log, and
`showToken()` prints it again. Re-running `setup()` is safe; it also migrates
older Sheets. If you update `Code.gs` and forget to re-run it, any tab or column
the new code needs is created on the next sync.

**Already made a standalone script?** Run `useSheet('<sheet id or URL>')` once,
then `setup()`.

### 2. Deploy it as a web app

1. **Deploy → New deployment**, click the gear next to *Select type*, choose
   **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**.
3. Deploy and copy the URL ending in `/exec`.

For later updates, use **Deploy → Manage deployments → edit → Version: New
version**. A *new deployment* gets a new URL, and every phone would have to
reconnect.

### Automatic backend deploys (optional)

Once this is set up, merging a change to `Code.gs` or `shared.js` updates the Sheet's script
and the web app by itself, with the same `/exec` URL. Until it is, the
*Deploy backend* workflow skips with a warning and you paste both files by hand
as above.

It needs three repository secrets (**Settings → Secrets and variables →
Actions → New repository secret**):

| Secret | What it is |
|---|---|
| `SCRIPT_ID` | Apps Script editor → **Project Settings** (gear) → *Script ID* |
| `DEPLOYMENT_ID` | **Deploy → Manage deployments** → *Deployment ID*. It is also the long part of the `/exec` URL between `/s/` and `/exec` |
| `CLASPRC_JSON` | The whole contents of the login file made in step 2 below |

1. Turn on the Apps Script API for your Google account at
   <https://script.google.com/home/usersettings>.
2. On a computer with Node.js, as the Google account that owns the Sheet:

   ```sh
   npx @google/clasp@3.4.1 login
   ```

   Approve it in the browser. That writes `~/.clasprc.json` (on Windows,
   `C:\Users\<you>\.clasprc.json`). Paste the whole file into the
   `CLASPRC_JSON` secret.
3. Add the other two secrets, then run it once by hand: **Actions → Deploy
   backend → Run workflow**. The last step asks the live web app for its
   version and fails if it is not the one in `Code.gs`.

The login file lets its holder edit your Apps Script projects, so keep it only
in the secret: never commit it or paste it into a chat. To cut it off, remove
*clasp* at <https://myaccount.google.com/permissions>. The workflow runs only
on `main`, never on pull requests. It keeps the project's own manifest and
replaces only the code. A change that needs a new permission (a Google service
the script has not used before) still needs one manual run of any function in
the editor to approve it.

### 3. Connect a phone

Open the live app in Safari, paste the `/exec` URL and the token, and tap
**Connect** (the URL and token are behind *Setting up a new Sheet?*). To install
it: **Share → Add to Home Screen**; the icon opens already connected.

Everyone in the group connects with the same URL and token. Each phone then
picks **More → Which one is you?**, which only sets the default payer and
highlights that person's row.

## Security model

**Why "Anyone" and not "Only myself".** A deployment restricted to your Google
account only answers requests that carry your Google session cookie. A page on
`github.io` is a different origin, so the browser never sends that cookie and
the request fails. Instead the deployment is reachable by URL, and the script
rejects every request without the shared token.

**Nothing secret is in this repository.** The backend URL and token are entered
on each device and kept in its `localStorage`. Anyone can load the page, but
without a token they cannot read or write anything.

**The token is the credential.** Treat it like a password. If it leaks, run
`resetToken()` and reconnect each phone. Everyone holding the main token has
full access to that Sheet.

**Per-person links.** Each person in the core group can have their own
**full-access** link (Settings → Links and invites → Access: Full access). It
can see and change everything, like the main link, but every change made with
it is recorded under that person's name: in the Changes tab, and in each
expense's "Added by" and "Last changed" fields. Those are set by the server
from the link used, never by the phone. To move the group over:

1. Make a full-access link for each of you, yourself included.
2. Each person opens their own link on their phone and adds it to the home
   screen (see *Inviting someone*). Check that History → Activity
   shows "You're using …'s own link".
3. Once everyone is switched, retire the shared link: on your own link, open
   **More → Links and invites → Retire the main link**. From then on the old
   shared link is refused, and a phone still using it is shown **Connect with my
   own link**; anything it had waiting goes up under the new link. **Bring the
   main link back** in the same place undoes it, and so does running
   `restoreMainLink()` in the script editor. While it is retired, the last
   full-access link can't be turned off.
4. Or, more drastic: run `resetToken()` in the script editor if you want
   the old shared link to stop working. Do this last: a phone still on the main
   link is locked out once the token is reset.

**Guest links are the exception.** Each one carries its own token, stored in
the `Access` tab and tied to one person and the projects you picked. The server
checks it on every request and sends that phone only those projects, and within
them only the expenses and settlements that person is part of. Nothing else
reaches their phone, so it can't be read out of it. They can add, edit and
delete expenses they're part of and log their own settlements. Every other
change is refused. Turning a link off (× next to it in Settings) takes effect on
their next sync. What they can see: the names of everyone on those projects, the
exchange rates, and the full details of each expense they're in, including other
people's shares of it. Scanning a receipt on their phone uses your AI key.

Optional AI keys are stored in the script's properties, on Google's side. They
never reach the phone or this repository.

## Using it

### Layout

- **Home** leads with your own number ("You owe A$114.00", and who to pay),
  then everyone's balance, then the latest expenses. Things that need a look
  show as a row of pills under it; the first pill opens the full list.
- **Adding an expense** is the amount, what it was for, and one line each for
  who paid, the split, category, date, place and repeat. Each line shows the
  current choice; tap it only to change it.
- **The tab bar** floats over the content and tucks in as you scroll down. The
  round **search** button and the **+** sit beside it.
- **Search**, as in iOS 27, lives in the tab bar. Tapping it turns the bar into a
  search field over History's list, filtering by what, where, who or how much as
  you type. The tabs shrink to the one you came from: tap it to go back and keep
  the search (it stays as a pill in History), or tap **×** to clear it.
- **Colour.** Each project has its own accent colour; change it in the project's
  settings. It is kept on that phone only.
- Glass (blur) is used for the controls that float over content, never for the
  content. It follows iOS 27's look: more frosted than before, so what scrolls
  behind a control doesn't muddle its labels. **Settings → Appearance → Glass**
  runs from *More clear* to *More tinted*, like the slider in iOS 27; it's kept
  on each phone. A web app can't read the iPhone's own setting, so set both.
- With *Reduce Transparency* or *Increase Contrast* on, or in a browser without
  blur, the glass is solid and the slider is off. Increase Contrast also darkens
  borders and secondary text, and fills the selected tab. Pinch to zoom works
  everywhere.
- The app declares its own light and dark looks, so Safari's *Adaptive Dark
  Mode* (iOS 27.3) leaves it alone.

### Projects

A project holds its own expenses, balances, settle-up, recurring items and
members. Tap the title on the home screen to switch projects, edit one or add a
new one. A project can have:

- **Dates or none.** On the first open of each day, the app switches to the
  project whose dates include today, or back to the ongoing project once a trip
  has ended. A project you pick by hand stays open for the rest of that day.
  Overlapping dates trigger a warning.
- **Currencies.** A project with only AUD hides all the conversion controls.
- **Places.** Free text, optional. Tapping one suggests its currency.
- **Members.** A fixed list of people, shown as a count in the header. A new
  trip starts with just you, so you tick who's going. A new ongoing project
  starts with everyone who exists at the time. **All** selects everyone
  currently on the roster.

Only a project's members are offered as payers and splitters on its expenses.
A person you add joins only the project you add them in: either the one whose
settings you are editing, or the current project when you add them under
**More → People**. A trip companion therefore never shows up in household
expenses, and a new housemate never shows up on a past trip.

Removing someone who already appears on a project's expenses shows a warning
first. They stay on those expenses, and their balance still shows.

Deleting a project deletes its expenses, settlements and recurring rules.

**Archive project** (in the project's settings) takes a finished project out of
the switcher without deleting anything. It asks first, listing any debts still
unsettled in it. Archived projects are listed under **Projects → Show
archived**, where you can open one to look back at it or **Restore** it.
Editing an archived project keeps it archived.

### Currencies and rates

Rates read as *1 AUD = 5.23 HKD*, the way people say them. They come from
[open.er-api.com](https://open.er-api.com), with
[Frankfurter](https://frankfurter.app) as the fallback. Fetched rates are cached
in the `ExchangeRates` tab for the day.

- **Add a currency** in **More → + Add currency**. The rate is fetched as you
  add it, so a mistyped code is rejected straight away.
- **Only the currencies in use are listed.** Settings shows AUD, the currencies
  of your current (not archived) projects, any currency someone settles in, and
  any used by an expense or settlement in a current project. The rest sit under
  **Show other currencies**, so archiving a trip tidies its currencies away.
- **Change the default** for one currency in Settings. It applies to new
  expenses until you clear it.
- **Override one expense** by typing over `1 AUD = …` on the add or edit
  screen. Only that expense uses the rate you type.
- **Editing keeps the original rate.** An expense opens at the rate it was saved
  with, so fixing a typo never re-converts it. Tap **Use today's** if you want
  it re-converted.

### Splitting

- **Equal.** Tap people out to exclude them.
- **Exact or percent.** Amounts are entered in the local currency, and the form
  shows how much is left to assign.
- **Itemised.** Line items are assigned to one or more people. Tax, tip and
  service go in one field and are shared in proportion to what each person
  ordered.

Shares are calculated in cents with largest-remainder rounding, so they always
add back to the total exactly.

### History

The home screen's recent list (the latest eight), History and the
settlement log are grouped by month, newest first, each with its count and
total. Tap a month to fold it, or use **Collapse all** / **Expand all**. What's
folded is remembered on that phone, per project.

### Categories and the breakdown

Each expense can have a quick category: Food & drink, Transport, Stay,
Activities, Shopping, Groceries, Bills or Other. While you type the description
the app suggests one ("Taxi to the airport" → Transport). Tapping a category
yourself stops the suggestions for that expense. Receipt scans fill it in too.

**History → Breakdown** shows a donut and a ranked list with amounts and
percentages, in AUD. Choose:

- **Split by:** category, place, who paid, or who it was for (everyone's shares side by side).
- **Counting:** everything spent, or one person's share ("My share" is what you personally consumed).
- **Period:** all time, or a single month.

Tap a slice or a row to pick it out. The row opens into the expenses behind it,
newest first, counted the same way so they add up to the row. Tap one to see how
it was split between people, and Open to go to the expense. Expenses saved before categories existed
are counted by a guess from their description, and the breakdown says how many.
Edit them to set one.

### Importing bank and card statements

**＋ → 🏦 Statement.** Pick the project, whose card or account it is, and whether
the card is mostly personal or mostly shared. Then choose a PDF statement or one
or more screenshots from a bank or card app. Everything is read on the phone:
a PDF's own text through pdf.js (a scanned PDF falls back to the offline reader),
and a screenshot through the offline reader. Nothing is uploaded and no AI is
used. Amounts are taken as AUD, which is what the card actually charged.

- **Bank statements** (date / description / debit / credit / balance) are checked
  against the running balance line by line. A line that doesn't add up is marked
  ⚠, so a misread amount shows straight away.
- **Card app lists** (merchant, amount, date) report how many transactions were
  read and their total, to compare with the app. Overlapping screenshots of one
  list are counted once, but two real identical charges on the same day are kept.
- Payments, refunds, transfers between your own accounts, cash withdrawals and
  direct debits are skipped automatically, with "Split anyway" if you need it.
  A payment to someone in the group is offered as a settlement.
- **Each line to review:** **Split** opens the form filled in, **Personal** skips
  it, **Already in** links it to an expense entered by hand (and can switch that
  expense to the card's actual AUD), and **Always ignore** stops a merchant
  coming up again.
- **Finish:** for a mostly-personal card, finishing treats the rest as personal.
  For a mostly-shared card, **Split the rest equally** adds them all at once.
  Re-importing the same statement recognises lines already dealt with.

Anything saved from a statement or a receipt scan is shown straight back with a
**Check this before moving on** step: the total, date, category and each share.

The PDF reader is part of the offline download (**More → Connection**, now about
12 MB). On a phone that already has the reader, tap Download again to add it.

### Excel export and the Report tab

**In the app:** History is searched from the tab bar and has one row of filter pills: person,
category, place and dates. Picking a person shows what each expense does to
their balance: green **+** is money owed back to them, red **−** is their share
of what someone else paid. The totals add those up. The download button at the top of History saves exactly what's filtered as an `.xlsx`
file. On an iPhone it opens the share sheet, so you can Save to Files, Mail or
AirDrop it. It's built on the phone, so it works offline. The workbook has four sheets:

- **Summary:** totals by category, month, place and person. Every figure is a
  formula over the Expenses sheet.
- **Expenses:** one row per expense, with the rate used, the AUD amount and each
  person's share, plus a check column that should read 0. Real dates, filters on,
  and totals that follow the filter.
- **Settlements:** payments logged in the date range, in their own currency and in AUD.
- **Balances:** who owes whom across the whole project, as the app works it out.
  The filters don't apply to this sheet.

**In the Sheet:** a **Report** tab has the same per-person rows for every
project, with filters on. A **Summary** tab has totals by category, month,
person and project. Pick a project and a date range in its yellow cells and every
total follows. Both are rebuilt on the first sync after any change, or from the
Sheet's **Trip Split → Rebuild Report and Summary** menu. Don't edit them by
hand: a rebuild overwrites everything except the three picker cells.

### Change log

Every change is recorded in the Sheet's **Changes** tab, and rows are only ever
added there. Each row has when, who, what, a one-line summary ("Changed "Dim sum":
amount_aud 120 → 130"), and the item before and after as JSON. That means a
deleted expense can always be found again. A phone re-sending something that
already landed is not recorded, so the log isn't cluttered with retries. Invite
links appear only as their first six characters. Full-access phones show the
newest 40 entries under **History → Activity**.

### Needs attention

When something wants a look, a **Needs attention** card sits at the top of Home,
with each item's fix one tap away:

- Payments to you waiting for your confirmation, and payments of yours marked
  not received.
- Changes that couldn't sync, and statement lines left to review.
- Possible duplicates: same payer, amount and currency, within a day.
- Foreign-currency expenses with no exchange rate, and expenses split with
  someone no longer in the project.
- Payments of yours still unconfirmed after a week, and expenses with no category.

It's worked out on the phone for the current project. Duplicates, missing
categories and old waiting payments can be dismissed (×), which hides them on
that phone only.

### Confirming settlements

A payment logged by anyone other than the person being paid shows **Waiting for
[name] to confirm**. That person sees "N payments to you to confirm" on Home, and
**Confirm received** / **Not received** in the settlement log. Only they can
answer, on their own link: the shared main link can't vouch for anyone.

- If the person being paid logs it themselves, it's confirmed straight away.
- A waiting payment still counts in balances, so nobody is asked to pay twice
  while they wait for an answer.
- **Not received** marks it disputed, with an optional note. It stops counting
  until it's confirmed after all or deleted.
- Each confirm and dispute goes in the change log. The status appears in the
  Settlements sheet and in the Excel export. Occurrences of a recurring transfer
  count as agreed when it was set up, and older settlements have no status.

### Deleted items

Nothing is lost on delete. Deleting an expense, a settlement or a project first
copies the whole item to the Sheet's **Deleted** tab, with who deleted it and when.
Deleting a project takes its expenses, settlements and recurring rules with it as
one batch, and restoring the project brings the batch back.

- **Undo:** right after deleting an expense or undoing a settlement, the
  message at the bottom of the screen has **Undo** for a few seconds.
- **History → Activity** on a full-access phone lists everything
  deleted and not yet restored, each with **Restore**.
- A restored expense keeps "added by" as whoever first added it. The row stays
  in the Deleted tab, stamped with who restored it and when, and the restore is
  recorded in the change log.
- Guests' deletes are kept too, but only full-access phones can see or restore them.

### Settle up

The app works out the fewest transfers that clear every balance by matching
the largest debtor with the largest creditor, so a chain A→B→C collapses to
A→C. For three or fewer people this is provably minimal. **Mark as settled**
logs the payment.

Tap a person's balance (or **Details** on the home card for your own) to see
what it is made of. Each expense and settlement moves a balance by a fixed
amount: what others owe on something they paid for (+), or their share of
something someone else paid for (−). The list shows only the ones since that
person's balance was last zero, with who paid, the total, the split and their
share; the lines add up to the balance exactly. Earlier, already-settled
transactions are one tap away. Tapping an expense opens it. Two filters at the
top narrow the list: start from **Since last settlement** (the person's latest
payment in or out) instead of the last time they were square, and show only
**What you owe** or **What you're owed**. The total then reads **Total shown**.

### Settling in another currency

Everyone settles in AUD unless you pick another currency next to their name in
**Settings → People** (or when inviting them). Say two people join part of a
trip and settle in MYR:

- Everyone on AUD stays in one pool. Balances net against each other and
  settle-up simplifies them as before.
- Each debt involving someone on MYR is worked out in MYR, using the exchange
  rate on the day of the expense, and settled one-to-one. The rate is saved with
  the expense, so later rate moves don't change it.
- MYR debts are never netted against AUD ones, so their being there can't change
  what the AUD group owes each other. The only effect is the fair one: on a
  dinner for five, everyone's share is a fifth.
- Settle up shows the AUD transfers first, then the MYR ones. Logging an MYR
  settlement records the MYR amount.

If two people on two different foreign currencies owe each other, it's settled
in the currency of the one who's owed.

### Inviting someone

**Settings → Invites → Invite someone.** Pick the person (or add someone new),
the projects they can see and the currency they settle in. Then send them the
link privately. Opening it connects their phone. They then tap **Share → Add to
Home Screen**, and the icon opens already connected: while a phone is connected
in the browser, its own link stays in the address bar and in the start address
the icon is saved with. That works for your own phone too, however it was
connected.

If an icon ever opens on the Connect screen instead (home-screen apps keep their
own storage, apart from Safari), tap **Copy my link** on the tip on Home in
Safari, then **Paste my link** in the home-screen app. A home-screen icon uses
its saved link only once: after **Disconnect** or a switch to another link, it
doesn't reconnect by itself. The link is created on your phone, so it works once
your phone has synced.

### Recurring

- **A recurring expense** (rent, a subscription): on the add screen, set
  **Repeat** and optionally **Until**.
- **A recurring transfer** (a regular payment between two people): **Settle up
  → Set up a recurring transfer**.

A transfer settles a debt, so on its own it *creates* one. If a housemate pays
you toward rent each month, the rent needs to be a recurring expense too.

The home screen shows what is due next. From there you can change the amount or
end date, pause, resume or stop a series. Occurrences that have already been
added are ordinary expenses, and stopping a series keeps them.

### Receipt scanning (optional)

Two extra ways to fill in the add-expense form: **📷 Scan receipt** and
**💬 Describe it**. The second works with the iOS keyboard's dictation. Both
only fill in the form for you to check; nothing is saved until you tap Save.

They need an API key, set once from the script editor:

| | Set with | Cost | Trains on your data |
|---|---|---|---|
| Gemini (Google AI Studio) | `setGeminiKey('AIza…')` | free tier | yes, on the free tier |
| Claude (Anthropic) | `setApiKey('sk-ant-…')` | a few cents per receipt | no |

Anthropic API billing is separate from any Claude subscription. If both keys are
set, Claude is used. `testAi()` checks a key without needing a photo, and
`listGeminiModels()` lists the models your key can use.

Behind the scenes, if a Gemini model has been retired, the code switches to the
replacement named in Google's error, then to whatever the model list offers. If
the service is overloaded, it retries with backoff before moving to another
model. Photos are shrunk on the phone to 1568px before upload, sent once, and
never stored.

#### Offline receipt reading

When Google can't be reached (mainland China, no signal, a request hanging for
45 seconds) or no key is set, **📷 Scan receipt** reads the photo on the phone
with [Tesseract.js](https://github.com/naptha/tesseract.js) instead. Nothing is
uploaded. It picks out the total, line items, service charge and discounts with
plain pattern matching. Every item starts out shared by everyone, so you untick
whoever didn't have it. If the items don't add up to the total, it falls back to
an equal split and says so. The note field ("Sam didn't drink") is only used by
the AI.

Download it once while you have Wi-Fi: **More → Connection → Download offline
reader** (about 10 MB). The engine and English / Simplified / Traditional Chinese
data are kept in `ocr/` on this site, not a CDN, and `sw.js` caches them on the
phone so they load with no connection. The language is picked by currency: CNY
reads Simplified, HKD and MOP read Traditional. Expect it to misread some Chinese
characters; the numbers are what matters.

The parser has its own tests: `node tests/parse-receipt.test.mjs`.

### Getting a new app icon

iOS keeps the icon it saved when the app was added, so after an icon change
each phone has to remove the app and add it again.

1. Open Trip Split from the home screen and tap sync. Wait until nothing is
   waiting to sync: the home-screen app keeps its own copy of your data, and
   iOS deletes that copy along with the icon.
2. Press and hold the icon, then **Remove App → Delete from Home Screen**.
3. Open the live app in Safari and pull down to reload it once.
4. If Safari shows the Connect screen, open your invite link (or connect with
   the URL and token) first.
5. Tap **Share → Add to Home Screen → Add**.
6. Open the new icon. If it asks to connect, tap **Copy my link** in Safari,
   then **Paste my link** in the app.

## Design notes

**Offline and blocked networks.** The UI never waits on the network, so adding
expenses, splitting and settling up all work with no connection. Google services
are blocked in some countries, and there the queue simply holds until you are
back online or on a VPN. Fetching new rates and seeing other people's changes
both need a connection.

The app itself is kept on the phone too. `sw.js` saves the page, manifest and
icons on first open. After that, each launch fetches a fresh copy if the site
answers within 4 seconds and opens the saved one otherwise, so the app still
opens with no signal or if GitHub Pages is slow or blocked. A new version
arrives on the next launch that can reach the site. The service worker only
handles this site's own files; requests to Google and the rate APIs pass
straight through.

**Writes are idempotent.** Saving the same id twice updates the existing row
instead of adding another. Editing or deleting something another phone has
already deleted also succeeds. So a save that reached the Sheet but lost its
reply can be retried safely.

**One rejected change never blocks the rest.** If the backend turns down a
change, the phone keeps it, marks it, and carries on delivering everything
queued after it. The home screen shows what is waiting, with **Try again** and
**Discard**. Waiting changes stay visible on the phone after it syncs, because
they are layered back on top of the Sheet's copy. Going offline part-way through
a sync loses nothing.

**Dates use the spreadsheet's timezone.** Sheets stores a typed date at midnight
in the spreadsheet's timezone, and the Apps Script project has its own
timezone setting, which can differ. Dates are always read and written in the
spreadsheet's timezone, so they never shift by a day.

**Only the backend creates recurring occurrences.** It adds whatever is due on
every sync, under the script lock, using deterministic ids
(`rc_<rule>_<date>`). Each rule keeps a high-water mark that only moves forward.
As a result, several phones can never create the same occurrence twice, and a
deleted occurrence stays deleted.

Monthly rules keep their day. A series starting on the 31st falls on the last
day of shorter months and returns to the 31st after. A new occurrence appears on
the first sync on or after its date.

**Names are the key that links an expense to a person.** Renaming someone
rewrites every reference, including expenses, settlements, recurring templates
and project member lists. Removing someone who appears on existing expenses
shows a warning first.

## Sheet layout

| Tab | Columns |
|---|---|
| `Projects` | id, name, start_date, end_date, currencies, cities, members, archived |
| `People` | name, currency (blank = AUD) |
| `Expenses` | id, date, city, description, paid_by, currency, amount_local, amount_aud, split_type, split_detail_json, item_breakdown_json, project_id, category, created_by, updated_by, updated_at |
| `ExchangeRates` | currency, rate_to_aud, last_updated, is_manual_override |
| `Settlements` | id, from, to, amount_aud, date, note, project_id, currency, amount_local, created_by, created_at, status, confirmed_by, confirmed_at, dispute_note |
| `Recurring` | id, project_id, kind, frequency, start_date, end_date, generated_through, paused, template_json |
| `Access` | token, person, project_ids, created, revoked, role (`guest` or `member`; one row per link) |
| `Changes` | when, who, action, type, id, summary, before_json, after_json (append-only) |
| `Deleted` | deleted_at, deleted_by, type, id, project_id, summary, item_json, batch, restored_at, restored_by |
| `Report` | generated: one row per expense with each person's share (rebuilt, don't edit) |
| `Summary` | generated: totals as formulas over Report, driven by a project and date picker |

`rate_to_aud` is AUD per one unit of the currency; the app shows the inverse.

## API

Every request is a `POST` with a `text/plain` body. That keeps it a CORS
"simple request", because Apps Script cannot answer a CORS preflight. The body
is `{ token, action, payload }`. Every response is either `{ ok: true, … }` or
`{ ok: false, error }`.

| Action | Payload |
|---|---|
| `bootstrap` | — (creates due recurring items, returns everything) |
| `sync` | at the top level, not in `payload`: `{ jobs: [{ qid, action, payload }], rev }`. Runs the jobs in order, returns `results: [{ qid, ok, error }]` and everything `bootstrap` returns plus `rev`. With no jobs and the current `rev`, it returns `{ unchanged: true }` instead |
| `version` | no token: `{ apiVersion, shared }` (`shared` is false if `shared.js` is missing from the script) |
| `retireMainLink` / `restoreMainLink` | —, from a full-access personal link only |
| `addExpense` / `updateExpense` / `deleteExpense` | expense, or `{ id }` |
| `addSettlement` / `deleteSettlement` | settlement, or `{ id }` |
| `addProject` / `updateProject` / `deleteProject` | project, or `{ id }` |
| `addRecurring` / `updateRecurring` / `deleteRecurring` | rule, or `{ id }` |
| `setPeople` | `{ people: [names], renames: { old: new } }` |
| `setPersonCurrency` | `{ name, currency }` |
| `createInvite` / `revokeInvite` | `{ token, person, project_ids }` / `{ token }` |
| `setRate` / `clearOverride` / `refreshRates` | `{ currency, rate_to_aud }` / `{ currency }` / — |
| `addCurrency` / `removeCurrency` | `{ currency }` |
| `aiStatus` / `parseReceipt` / `parseText` | — / `{ image, … }` / `{ text, … }` |

With an invite token, only `bootstrap`, the expense and settlement actions, and
the AI actions are allowed, and each is limited as described under Security
model.

The AI actions run outside the script lock, because they take seconds and touch
no rows.

**One request per sync.** The app sends its whole queue with `sync` and gets the
fresh copy back in the same response, so ten changes made offline cost one round
trip, not eleven. Every write moves the Sheet's revision on (typing in the Sheet
does too). A phone that already holds the current revision is told so and keeps
its copy. Everyone still gets a full copy on the first sync of each day, which is
when rates refresh and recurring items fall due, and **More → Sync now** always
fetches one. Rows deleted by hand in the Sheet don't move the revision; use
**Sync now** after that. Against a backend older than this, the app falls back
to one request per change.

## Troubleshooting

- **The app shows a GitHub 404 page.** GitHub Pages is off, for example after
  the repo was made private (free accounts can't host Pages from a private
  repo) and back to public. Turn it on again in **Settings → Pages**: source
  *Deploy from a branch*, `main`, `/ (root)`. A phone that has opened the app
  before keeps opening its saved copy meanwhile, and its data is unaffected.
- **`setup()` "runs" but nothing happens.** The dropdown is set to a different
  function. Select `setup` and run it again.
- **"Backend returned non-JSON".** The deployment's access is not set to
  *Anyone*.
- **"The Sheet's script is older than this app."** The app needs a newer
  backend than the one deployed. With automatic deploys, check the *Deploy
  backend* run under **Actions**. Otherwise repaste `Code.gs`, then **Deploy →
  Manage deployments → edit → New version**. Then tap **Try again** on the phone.
  Changes made in the meantime are kept on the phone.
- **"N changes couldn't sync."** The message under it gives the reason. **Try
  again** retries them; **Discard** drops them from that phone.
- **The home-screen icon doesn't change.** iOS saves the icon when you add the
  app and never updates it, so a new icon only shows once the app is removed
  and added again (steps under *Getting a new app icon*). iOS also caches icons
  by URL, which is why the filenames carry a version: after changing
  `icon.svg`, bump `VERSION` in `tools/mkicon.mjs`, run it, and update the
  filenames in `index.html`, `manifest.webmanifest` and `sw.js`.

## Files

| File | |
|---|---|
| `index.html` | The whole frontend: markup, styles and logic |
| `Code.gs` | Apps Script backend |
| `shared.js` | Categories, split labels and the share maths: loaded by the app and pushed to Apps Script next to `Code.gs` |
| `tests/` | `node tests/<name>.test.mjs`: receipt parsing, the currency ledger, categories and the breakdown, the Excel export, the Report tab, statement import, invite access control, the change log, deleted items, settlement confirmation, the needs-attention list, one-request sync, and retiring the main link with the file the app and script share (runs `Code.gs` against a fake Sheet in `fake-gas.mjs`) |
| `tests/e2e/` | Browser tests: phone-sized Chromium pages driving the real app against `Code.gs` on the fake Sheet. Needs Playwright (`npm install --no-save playwright`) |
| `tools/run-tests.mjs` | `node tools/run-tests.mjs [unit\|e2e]` runs them all |
| `.github/workflows/` | `test.yml` runs every test on each pull request; `deploy.yml` pushes `Code.gs` to Apps Script on merge |
| `manifest.webmanifest` | Web app manifest |
| `icon.svg`, `icon-*-v3.png`, `tools/mkicon.mjs` | The app icon, the PNGs made from it, and the script that renders them (`node tools/mkicon.mjs`, needs Playwright) |
