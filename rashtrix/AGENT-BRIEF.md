# The Producer Agent: build brief

The spec for an AI shift producer that runs Rashtrix 24×7 News and Raisina Wire around the clock,
under the owner's direction. Decisions are the owner's (December 2026). Steps 1 to 5 are built
(section 12); it is off until the owner turns it on at `/mybrief`. Read `rashtrix/BRIEF.md` and `README.md` first.

## 1. What it is

A duty producer with a written mandate, not an autopilot. It watches everything, chooses and ranks
stories, builds and runs the rundowns, and reports to the owner. It brings the owner in on any
editorial call outside the Editorial Charter. The charter (`src/charter.js`) is its rulebook.

Every action falls into one of three levels:

| Level | Meaning | Examples |
|---|---|---|
| **Do** | Acts and logs it | Fill the next half-hour wheel, reorder headlines, swap a stale story, run :28 / :58 headlines |
| **Do and tell** | Acts, then reports it | Drop a story whose facts changed, pull a wire rewrite that failed the charter check, hold a story that failed the media gate |
| **Ask first** | Drafts the decision and waits | Anything outside the charter or legally risky (section 7) |

The app's existing "Autopilot" switch (the channel playing its own running order) stays as it is.
The agent sits above it and decides when to use it.

## 2. Decisions

| Subject | Decision |
|---|---|
| AI brain | **Mistral, free** (the Experiment plan, `MISTRAL_API_KEY`). **Lean later**, the owner's option: Claude Haiku via the Anthropic API (prepaid credit, about $12–20 a month), switched on in the agent panel with a monthly budget. Rules mode runs with no key. The wire desk keeps its own free Gemini allowance. Workers AI (free) does the story matching. |
| Voice | **Free**: Google Chirp 3 HD inside the existing 950,000-character monthly cap. Made to fit by the tier system (section 5). Azure Speech free tier (0.5 million a month) is an optional reserve only. No second Google account or project to multiply free quota. |
| Media gate | Nothing goes on air without voice **and** a real photo or video. A map or graphic does not count. |
| Exemptions | Full-screen **breaking cards** (text and music) and **segments** (motion graphics) are exempt. |
| Trend channels | Follow **only ABP Ananda and News18 Bangla**. Republic Bangla and Calcutta News are permanently excluded, even as a signal. |
| Owner sheets | **11:00 Day Sheet** and **17:00 Primetime Sheet**: tone **and** story or issue priority, confirmed by the owner. Editable and resettable at any time. |
| On air vs website | The website stays a full news wire. The channel is curated (tiers, reruns, video first). |

## 3. The owner's Day Sheets (11:00 and 17:00)

They replace the 11:00 and 17:00 Desk Briefs (`src/ownerbrief.js`), so the owner gets one message.
They are sent as a push notification, on Telegram (with buttons) and in the app (`/mybrief`).

**11:00 Day Sheet** (covers the day until 17:00) and **17:00 Primetime Sheet** (covers 17:00 until
the next 11:00). Each carries:

- what ran since the last sheet, what the owner overturned, any corrections
- the diary: Assembly sessions, court hearings, rallies, results
- what ABP Ananda and News18 Bangla are leading with now
- **proposed tone**: normal / high alert / election / mourning / festival
- **proposed story and issue priority**: a ranked list. The owner reorders it, pins, drops, or
  adds an issue to follow all day (for example, "the SSC recruitment case")
- stories and issues to avoid or play down
- for 17:00: the proposed primetime lead and order

Rules:

- **Edit any time** from Telegram or the app. A change applies at the next wheel build (about a minute).
- **Reset** goes back to the charter defaults at once.
- **If the owner has not confirmed a sheet**, the last confirmed sheet carries on, marked
  "not confirmed". The agent never sets a tone or priority on its own. It reminds the owner at
  30 and 60 minutes.
- The sheet's tone and priority are added to every AI instruction while they apply. The charter's
  fixed facts and legal rules stay above them. A priority can raise a story; it cannot skip
  verification.

## 4. Trends from Bengali channels

- **Sources:** ABP Ananda and News18 Bangla only. Their YouTube uploads and live titles
  (`playlistItems.list`, about 1 unit per check), and their websites' RSS feeds.
- **Matching:** their headlines are grouped into stories (Workers AI multilingual embeddings, free)
  and matched to ours.
- **Trend score** per story: how many of the two carry it, how recently, whether it is on their
  live air now, and whether we already have it. It raises a story's rank and flags "trending in
  Bengal, we have nothing".
- **Never** copied: their wording and pictures are not used. Their videos never go on air
  (copyright).
- **Trending is not true.** Verification rules are unchanged. Trending communal or unverified
  stories go to the owner first.

## 5. Tiers: a curated channel, not a wire

Every story gets a tier from the owner's sheet, the trend score and the charter:

| Tier | A day | On air | Reruns |
|---|---|---|---|
| **1: Lead** | 3–5 | 45-second AVO, top of every bulletin | Every hour until a newer development replaces it |
| **2: Major** | 8–12 | 30-second AVO | 3–4 times over about 6 hours |
| **3: Brief** | 15–20 | One voiced headline line, no AVO | In the headline sets |
| **4: Website only** | The rest | Not on air | — |

About 20 new AVOs a day, instead of up to 45 (`src/avo.js`). The agent asks the owner before
raising the Major limit on a big news day.

**Reruns cost no voice**: each recording is made once and replayed.

**Scripts carry no time words** (no "আজ সকালে", "এইমাত্র"); the graphics show the time. So a
morning recording is still correct when it reruns in the afternoon.

**Updates, not re-recordings**: when a lead story develops, only the new sentence is voiced
("নতুন খবর: …") and played before the existing recording.

### Voice budget

| | Characters a day |
|---|---|
| Lead AVOs (5 × about 650) | about 3,300 |
| Major AVOs (12 × about 450) | about 5,400 |
| Updates to developing stories | about 3,000 |
| New headline lines (about 60 × 70) | about 4,200 |
| **On air in total** | **about 16,000 a day, about 480,000 a month** |

That leaves about 470,000 of the 950,000 cap for Listen and big news days. The agent keeps a daily
voice budget so the month cannot run dry. If the budget runs low, the **lowest-priority** items are
held first; the owner's priority stories are always voiced.

## 6. The media gate and video first

### The gate

Checked before any item enters a wheel or the rotation:

| Item | Must have |
|---|---|
| AVO story | Voice track ready, plus a video clip or at least 2 checked photos |
| Each headline | Its line voiced, plus a photo or video |
| Bulletin story | Voice, plus a photo or video |
| Breaking card, segment | Exempt |

If something is missing, the agent tries, in order:

1. Voice: orders the recording inside the daily budget.
2. Video: a Rashtrix YouTube video or a library clip about the story.
3. Photos: the existing picture search (`src/bulletinimg.js`; never a TV channel's picture).
4. **The file-photo library** (new): Rashtrix's own or licensed photos of the regular faces and
   places (the CM, the Governor, party leaders, Nabanna, Lalbazar, Calcutta HC, the Vidhan Sabha;
   police, court, hospital). The team uploads them once; the agent matches by the people and
   places in a story.
5. Otherwise the story is **held, not aired**, and the desk gets a "needs picture" alert with a
   one-tap upload. In a headline set, the next-best story with media takes its place, so the set
   never runs short.

This replaces today's behaviour in `src/avo.js`, where a story with fewer than two photos is told in
motion graphics. The gate is for TV only: wire rewrites and briefs on the website keep their
no-photo rule.

### Video first

- **Rashtrix's own YouTube videos are the backbone of airtime.** They carry their own sound, so
  they cost no voice and need no picture search.
- A story with a Rashtrix video uses the video instead of an AVO. The agent matches uploads to
  stories and tells the team which top stories have no video yet.
- Only Rashtrix's own channel. Official government channels (PIB, the Assembly) are possible only
  if the owner, as CLO, approves the rights.

## 7. When the agent asks the owner

Always "ask first":

- going outside the charter: a subject with no stance set, or a new kind of story
- legal risk: naming the accused, minors or victims; contempt of court; defamation; IT Rules or
  DPDP questions
- communal or religious violence
- unconfirmed breaking news (one source only, or social media only)
- putting a government or opposition claim in our own voice
- corrections or takedowns of our own original reporting (not wire rewrites)
- sponsor or ad conflicts with a story
- election material: the exit-poll blackout and official-figures rules
- anything the agent marks "low confidence"

With no answer, the agent **holds**; it never goes ahead. The owner sets the timeout per type (for
example, breaking: alert again after 10 minutes).

## 8. The hour clock

The agent fills each of the 48 half-hour wheels (`liverundown.html`, `src/engine.js`) from one
pattern, for each channel (horizontal and vertical). For example:

| Minute | Item |
|---|---|
| :00 | Bulletin: Lead and Major AVOs (reruns, unless something new) |
| :05 | Rashtrix YouTube videos |
| :15 | A segment (no voice needed: explainer, সংখ্যায় আজ, আজকের দিনে) |
| :20 | Rashtrix YouTube videos |
| :28 | Headlines (Tier 1–3 lines, voiced once) |

The same pattern repeats from :30. The owner can change the pattern.

## 9. Free tier and rules mode

- **Mistral's free plan** is the agent's own (not shared with the wire desk). It thinks every 20
  minutes (about 72 calls a day, far inside the free limits). Mistral's free plan may use what it
  is sent to train its models, so the agent sends only published headlines, the charter and the
  owner's sheet: never drafts, sources or legal matters.
- **Rules mode** when the allowance is spent: the wheels, tiers, reruns, media gate, trend ranking
  by counting and the owner's sheet priorities all keep running. AI judgment and drafted
  escalations stop; the owner gets plain alerts, and breaking news goes out only with approval.
  The channel never goes dark.
- **Lean switch, Claude Haiku**: every 10 minutes, about $12–20 a month from prepaid credit. The
  cost meter shows the month's spend against the owner's budget, alerts at 80% and 100%, and at
  100% the agent goes back to Mistral until the next month. A brain that fails (quota, key,
  outage) rests for a while and the next one answers: Haiku → Mistral → rules.

## 10. What the agent never does

Edit the charter; write original reporting under a reporter's name; change legal or compliance
pages; override the owner; touch code, deployments or `main`. It keeps the existing rules: no
photos or sources on wire rewrites and briefs; Bengali in the house style (`BENGALI_STYLE` in
`src/wiredesk.js`).

## 11. Where it lives

- **Rashtrix**: a new module in the Rashtrix Worker on the existing minute cron. It works through
  the same admin APIs as the producer and PCR, as a user with its own **Agent** role: limited
  permissions, its own audit trail, "agent" in the as-run log.
- **Raisina Wire**: stays a separate Worker and database. The agent connects over a scoped API
  token; Raisina Wire gets a small agent API on its own branch line. One shared story plan, each
  brand with its own voice and charter. No shared database.
- **Calibrex control room**: a Producer Agent panel (live reasoning, approval queue, chat), an
  autonomy setting per channel (advise only / do with approval / do and tell), a **kill switch**
  (also on Companion), and agent suggestions in the PCR preview column.

## 12. Build order

Each step is deployed and usable before the next. All five are built; what each one does in the
code is in `src/agent.js` (top comment).

1. **Rules core**: tiers, reruns, the hour clock, the media gate, the voice budget, the trend watch
   and the 11:00 / 17:00 sheets with edit and reset. No AI needed.
2. **Producer**: AI story ranking within the tiers, wheel building from the owner's priorities,
   holds and swaps, Telegram reports. The file-photo library.
3. **Escalation queue**, the Calibrex agent panel and the kill switch.
4. **Raisina Wire link-up** through its scoped API.
5. **Cost meter** and spend alerts for Claude Haiku (the Lean switch).

Keys the owner adds, only when a step needs them: none for step 1; `MISTRAL_API_KEY` (free) for
step 2; `ANTHROPIC_API_KEY` (prepaid) only if the Lean switch is wanted; an Azure Speech key and
region only if the voice reserve is ever needed.

### As built (December 2026)

- **Step 2**: the judgment (`src/agentai.js`) proposes a tier for each of the top 20 published
  stories and flags what the owner must decide; its tier adds to the rule score (lead +20, major
  +10, skip −15). The file-photo library (`agent_photos`). Video first: Rashtrix's own YouTube
  videos at :05 and :20 of each half-hour (Live Rundown adds), matched to the stories on air.
  Shift reports on Telegram at 08:00, 14:00, 20:00 and 23:00.
- **Step 3**: the approval queue (`agent_asks`). Verified news is never stopped: only a communal or
  an unconfirmed flag (`HOLD_KINDS`) holds a story off air (bulletins, headlines, AVOs) until the
  owner answers on Telegram, `/mybrief` or `/agent.html`, with one reminder at the owner's interval
  (10 minutes for unconfirmed news, 60 for communal). Every other flag is a note: the story airs,
  the owner is told ("অ্যামির নোট"), and a no takes it off air; with no answer in two hours it stays
  on air. Without AI, rules flag communal violence (no rule for victims or minors: the wire desk
  never names them). Refined after the first week (the AI
  raised 340 questions in six days, most of them wrong):
  - An AI flag stands only when the story's own words show the risk (`FLAG_SHOWS` in
    `src/agent.js`: sexual crime, minors, suicide, sub judice for legal; religion or community for
    communal; social media, rumour or unnamed sources for unconfirmed); an attributed quote is not a
    claim; charter and doubt are not for a story the AI itself chose as lead or major. At most three
    flags a judgment. The brief tells the AI what is not a flag (arrests, death tolls, party clashes).
  - One question per event: a new version of a story (bge-m3 cosine 0.65 or more, same kind) joins
    the open question quietly and takes its answer; one the owner already answered takes that answer
    only at 0.75 or more.
  - At most four question messages an hour on Telegram (a breaking always goes); the rest wait on
    `/mybrief` and go out as the hour allows.
  - Questions lapse: a lead question in 30 minutes, the day's limit question with the day, a note
    in two hours (on air), a holding question in six hours (it stays off air).
  - Approve mode: one lead question at a time; the story airs as major while it waits, and the
    owner's yes makes it a lead. Autonomy: advise / approve
  / do (one setting for both channels). The kill switch: `/mybrief`, `/agent.html`, Companion
  (`agent-off`, `agent-on`). The Calibrex panel is `/agent.html`.
- **Breaking waits for the owner**: while the agent runs the screens (approve or do), a new breaking
  from anyone but the owner is held as a question (`agent_asks` kind `breaking`, its lines, picture
  and channels kept in `data`). The owner's yes on Telegram, `/mybrief` or `/agent.html` sends it at
  once; no answer in an hour and it lapses (a yes after that does not send it). The owner's own
  breaking, clearing a card and playing one again from the log go at once. The Breaking desk shows
  what waits and what became of it. A switch on `/agent.html` turns this off.
- **Agent suggests in the PCR**: a panel in the PCR's right-hand column (`/api/admin/tv/agent/suggest`)
  lists up to five stories the agent ranks highest that are ready with voice and pictures and have
  not aired in 45 minutes (with why: lead, live on ABP Ananda or News18 Bangla, the sheet's issues,
  the AI's reason), and its YouTube videos in the next half-hour. PV loads one into preview; the
  PCR decides and takes it. Nothing goes on air from the panel by itself.
- **Step 4**: Raisina Wire is read through its public API (`/api/articles`) every 15 minutes: what
  it leads with, and what Rashtrix has nothing on, in the panel and the shift reports. With the
  secret `RW_AGENT_TOKEN`, every 15 minutes the agent also sends Raisina Wire a desk plan
  (`POST /api/agent/plan`, Bearer token): Rashtrix's leads with the reason, the lead and major
  stories Raisina Wire has nothing on, the stories held for the owner, and the AI's note. Raisina
  Wire's side (the plan link and a box on its admin overview) is a change on its own branch line,
  prepared separately and merged into `main` only by the owner. It is a plan for Raisina Wire's
  editors: nothing is published there by the agent.
- **Step 5**: the cost meter on `/agent.html` and `/mybrief`.
