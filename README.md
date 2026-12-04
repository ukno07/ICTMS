# Fieldline · Inter-College Tournament Management System (ICTMS)

Fieldline runs an inter-college tournament from entry submission to the official result. Students can browse as visitors or create an account for their own dashboard. Representatives submit rosters, organizers review entries and publish schedules, and officials score their assigned matches.

## Live demo

[Open Fieldline on Render](https://ictms-gp21.onrender.com/).

Select **Sign in**. The form starts with the organizer email. Replace it with the email for the role you want to demonstrate.

| Role | Login ID | Live demo password | What to demonstrate |
| --- | --- | --- | --- |
| Demo Student 1 | `student1@fieldline.test` | `1234` | Enter a tournament and track the entry |
| Demo Student 2 | `student2@fieldline.test` | `1234` | Submit a second entry for fixture generation |
| Demo Student 3 | `student3@fieldline.test` | `1234` | Demonstrate another student account |
| Organizer | `org@fieldline.test` | Get it from the project owner | Publish events, review entries, schedule fixtures, and correct results |
| College representative | `rep@fieldline.test` | Get it from the project owner | Submit college entries and rosters |
| Match official | `official@fieldline.test` | Get it from the project owner | Score assigned matches and confirm results |
| Second official | `official2@fieldline.test` | Get it from the project owner | Score fixtures assigned to the second official |

The hosted staff accounts use the password configured privately through `FIELDLINE_PASSWORD`. Visitors can browse tournaments, fixtures, and results without signing in. Students who register their own accounts sign in with the email and password they chose.

## Run on your laptop

1. Install **Node.js 24 LTS** or another Node 24.x release with built-in SQLite. Check with `node --version`.
2. Extract the project. In Windows Explorer open the **ICTMS** folder, click the address bar, type `cmd`, and press Enter.
3. Run **`node server.mjs`** and open **http://localhost:3000**. Leave the terminal open during the demonstration. Use **Ctrl+C** to stop.
4. Select **Sign in**, choose a demo role, then select **Sign in** again. Each role has its own dashboard. Students can use the public directory and match centre without signing in.

The standalone app needs no npm installation, external database or internet connection. The first run creates `data/fieldline.sqlite`. It contains the demo season, accounts and subsequent edits; restarting the server preserves them. Dates are set relative to the day the database is first created. Back up the data directory while the server is stopped. For a fresh rehearsal, use a different `FIELDLINE_DATA` directory. Keep the original directory if you want its records.

### Student registration

Select **Student registration**, enter your name, college, email, and a password of at least eight characters, then select **Create account**. The app signs you in and opens your student dashboard. On later visits, use **Sign in** with the same email and password. From **Tournaments**, open an event that is accepting entries and select **Enter tournament**. For an individual event, provide your student ID. For a team event, provide your student ID, team name, and teammates’ names and student IDs. Track the organizer’s decision in **Workspace → My entries**. College representatives can also submit tournament rosters.

### Local demo passwords

On a fresh local database, use the same login IDs listed above. The three dummy students use `1234`. The four staff accounts use `Fieldline2026!` by default, or the value of `FIELDLINE_PASSWORD` if it was set when the database was created. The sign-in form offers staff shortcuts in local demo mode. Use fictional data for demonstrations.

## Five-minute demonstration

| Time | Role and action | What the examiner sees |
| --- | --- | --- |
| 0:00–0:35 | As a visitor, filter by Badminton, then open the Inter-College Badminton Open | Host, venue, dates, entry deadline, eligibility rules and registration status |
| 0:35–1:15 | Sign in as Representative. Open the badminton event, choose **Submit entry**, and enter `U101, Ananya Das` | A receipt with an entry ID and **Pending** status in the representative desk |
| 1:15–1:55 | Switch to Organizer. Under **Eligibility review**, examine the rules and roster and approve the entry | Approved entrant on the public event page. To demonstrate corrections, return an entry with a reason, edit it as Representative, and review it again |
| 1:55–2:45 | In the organizer desk choose **Generate fixtures** for **Varsity Football Cup**. Keep the four seeded football entrants, first slot, venue and assigned official; publish | Two semifinals plus a final with winner placeholders. The representative's demo mailbox receives the schedule |
| 2:45–3:35 | Switch to Match official, choose the first Varsity semifinal, save a live score, then reopen it, confirm the final score, and save | Live score appears in the match centre. The confirmed winner fills one side of the final |
| 3:35–4:20 | Switch to Organizer. Open the football fixture and choose **Correct result**. Supply the signed-sheet reason. Inspect **Bracket** | Updated bracket and before/after audit entry. Use the seeded basketball league's **Standings** tab to demonstrate league rankings |
| 4:20–5:00 | Edit a scheduled fixture's venue. Open the representative desk and expand its notification | Match, new venue, start time and delivery status |

**To show publication:** Choose **Publish tournament** in the organizer desk. Enter a new event, a registration deadline on or before its start, and eligibility rules. It immediately appears in the public directory. Use **Individual** for singles or configure the minimum and maximum roster for **Team**.

**To show a delivery failure and retry:** In the representative desk open **Preferences**, keep the demo address subscribed and tick **Demo: fail the next fixture email once and retry**. As Organizer, change one scheduled match's venue. The mailbox records the failure, then shows **Delivered**, with two attempts and the last error after the retry. Allow about 30–50 seconds with the server running.

## Requirement coverage

The numbers below use the pasted requirements. They correspond in order to SRS 3.2.1–3.2.8.

| Requirement | Implementation and checks |
| --- | --- |
| 1.1.1 Accounts and roles | Server-authorized actions, salted password hashes, expiring HTTP-only sessions, assigned college and role dashboards. Invalid credentials and forbidden actions return errors. |
| 1.1.2 Publication and discovery | Publish with rules, dates and entry deadline. Search or combine sport, college and active-date filters. View public details and registration status. |
| 1.1.3 Entry and roster | Individual or team entries from students or college representatives, size validation, event-wide duplicate student ID detection, deadline checks, pending receipt and resubmission. |
| 1.1.4 Eligibility review | Review rules alongside student names and IDs. Approve, reject or return. Reasons are mandatory for return/rejection. Version checks reject stale reviews. |
| 1.1.5 Fixtures and venues | Seeded single-elimination including byes or single round robin. Choose venues, officials, duration and a sequence of slots; list exact available starts for breaks. Checks overlapping intervals across tournaments for shared venues, officials and student IDs. |
| 1.1.6 Live scores and confirmations | Assigned officials update scores. The public view refreshes every eight seconds while visible. Whole nonnegative scores only. Knockout finals require a winner. |
| 1.1.7 Standings and corrections | Only confirmed results count. Set win/draw/loss points and first tie-break when publishing. Knockout winners advance automatically. A reasoned correction updates standings/brackets, preserves before/after scores and blocks a winner change when the next match has started. |
| 1.1.8 Schedule notifications | Verified opt-in, verification codes for address changes, publication/rescheduling messages, durable delivery queue, failure record and automatic backoff. Demo mailboxes and an optional real email provider are supported. |

### Non-functional requirements

The SRS names these qualities without numeric acceptance targets. These are the implementation choices and verification boundaries.

| Quality | Evidence |
| --- | --- |
| Correctness | Repeatable acceptance tests for all eight workflows, validation, ranking and knockout propagation. |
| Portability | One Node.js entry point, built-in SQLite, relative filesystem paths, no native package installation. Tested on Linux with Node 24; Windows and macOS use the same launch command. |
| Efficiency | Reuses the browser view when data is unchanged; skips polling hidden tabs. Fixture generation supports 2–32 approved entrants. The database stores one versioned JSON snapshot for this classroom workload. Large-scale throughput has not been benchmarked. |
| Usability | Public discovery, role-specific controls, responsive layouts, labelled forms, keyboard-operable dialogs, specific validation messages and visible receipts. All schedule times use India Standard Time. |
| Reusability | The same scoring, scheduling, review and notification modules run in the local server and hosted Worker. |
| Reliability | Atomic, revision-checked writes protect entries, brackets and the email queue. Sessions and retries survive restarts. Leased mail claims and provider idempotency keys reduce duplicate deliveries. |
| Maintainability | Separate UI, API, domain rules, persistence and transport modules. Acceptance tests use Node's built-in test runner. |

## Email setup and scheduling rules

- The reserved `@fieldline.test` addresses use an internal demonstration mailbox. Each delivered message appears in **Workspace → Schedule notifications**. They are pre-verified fixtures.
- For email to a real address, configure **`RESEND_API_KEY`** and **`MAIL_FROM`** in the server environment. Use a sender already verified with your mail provider. Keep these values outside source control. In **Preferences**, enter a real address, opt in, and verify the code received there. Verification is required again when changing addresses.
- Failed messages retry after 30 seconds, then 60 seconds, with delays capped at one hour. Stopping the laptop pauses work; pending retries resume when the server restarts. The Node server checks every 15 seconds, and the hosted demo processes pending mail on activity. A hosted Worker can also invoke its scheduled handler from a configured cron trigger. A provider acceptance response confirms handoff to the provider; final delivery to a recipient's inbox depends on the mail service.
- Venues have one court or pitch per distinct name. Use a distinct name for each playable court. Student IDs are unique across participating colleges for this prototype. Use a college-prefixed student ID if institutions use overlapping local roll numbers.
- Seed 1 is the top seed. Publishing fixtures closes entries for the event. Consecutive slots begin at the entered time. Alternatively enter exact available slot starts. Parallel matches require distinct venues and officials. Changing a fixture validates dependencies and conflicts again.
- A score entered without checking **Confirm** marks the match live. The official can start a scheduled match during a rehearsal. Only the assigned official can do this. Once final, an organizer must enter a correction reason.

## Tests and source map

Run **`node --test`** from the project folder. Tests use separate temporary data. They include actual HTTP startup and restart, forbidden operations, duplicate registrations, stale writes, schedule conflicts, winner-change protection, ranking updates, verified opt-in, failed mail and concurrent claims.

| Path | Responsibility |
| --- | --- |
| server.mjs | Standalone HTTP server, SQLite persistence and background retry timer |
| public/ | HTML, responsive CSS, image, display helpers, forms and navigation |
| core/api.mjs | JSON API, session handling, authorization and role-specific response projection |
| core/entries.mjs | Publication, submission and eligibility review |
| core/fixtures.mjs | Scheduling, conflicts, scoring, bracket propagation and standings |
| core/mail.mjs | Verified subscriptions, outbox, demo mailbox, real email transport and retry |
| core/store.mjs | Atomic revision checks and hosted database adapter |
| core/seed.mjs | First-run demonstration season |
| tests/ | Repeatable acceptance and persistence checks |

The class demonstration uses fictional teams and participants with illustrative scores. All team and tournament changes made through the application are persisted.

