# Build RaatSaathi end to end for AWS Winter Hacks

Act as the product designer, full-stack engineer and QA engineer for this repository. Build the working application now. Use your terminal, edit the actual files, run it, interact with it in a browser, fix defects and leave it ready to record. A design proposal, a collection of components or a static prototype is incomplete. Make sensible decisions independently. Inspect the repo and applicable instructions first, preserve unrelated work and keep going after each milestone. If the repo is empty, initialise the project here. Use fresh work for this event. Never fabricate repository history, integrations, deployment links, measured outcomes or test results.

## 1. The first 15 seconds

RaatSaathi helps a night-shift coordinator and shelter caretakers keep families together during a Delhi cold wave. The entire product should make one problem obvious.

**Seven people need shelter. Seven places are available. Why is one family still waiting?**

Open directly into a populated, interactive dispatch board. One prominent action, **Plan together**, should visually solve this puzzle using a real backend computation. A judge must understand the difference without reading documentation or signing in. The demo is fictional. Show a persistent, tasteful “Simulation · Fictional shelters” label. No real locations of vulnerable people, personal records, images of distress or implied government partnership.

The Winter Hacks deadline is the end of Sunday, 20 December 2026, IST. Prioritise a reliable recording under three minutes. This is a working hackathon prototype. Never claim it is suitable for real emergency dispatch without operational validation.

Keep the app runnable after each milestone. First connect the opening board to the real solver and get the comparison working. Next bring up the Lambda handler and persistence, then implement both roles, conflict handling and the walk-in scenario. Finally test the experience, polish the screens and produce the recording materials. If the available build time is tight, skip optional AI and cosmetic extras first. Protect the core demo and AWS evidence.

## 2. Visual direction — a winter night in Delhi

Create a distinctive operational interface that feels designed for this one story. Give the viewer a beautiful, legible night scene with warm destinations. Use a custom vector illustration as the working allocation board. Every important mark should convey real state.

- Start with an ink navy canvas (#091522), slightly lighter surfaces (#102338), fine blue-grey separators (#284052), ivory text (#F3F6FA), warm amber (#FFC56B) for the main action and shelter lights, mint (#63DBB4) for confirmations and muted coral (#FF9289) for issues. Check actual contrast. Keep copy readable and use shape and text alongside colour.
- Build a simple original roof-and-crescent mark, a well-spaced RaatSaathi wordmark, and an understated illustrated Delhi skyline with sparse warm windows. Keep the illustration quiet behind the operational content. Use restrained street lines and a soft river bend to give the scene depth. Mark this as a schematic with simulated journey times. No dependency on external maps, API keys or remote pictures.
- Use a locally bundled, licensed modern sans such as Manrope or Plus Jakarta Sans and tabular numerals. Use a clear type scale, confident large numbers, an 8px spacing system, generous breathing room, consistent line icons, small radii and visible focus states. Avoid excessive gradients, glass panels, repeated generic statistic cards, fake live feeds, decorative charts, emoji icons and placeholder copy.
- At 1366×768 the top bar, current result, both shelters, all three families and primary action must be visible without scrolling. At 1440px provide more breathing space. The compact header holds the mark, simulation label, runtime indicator and role switch. Below it, the dominant left area contains the schematic. A narrower right column lists the family queue, status and primary action. Put secondary actions in context. Keep the opening frame calm. No marketing page, intro modal, giant sidebar or empty dashboard.
- On the schematic place the three family groups at the left and two shelter buildings at the right. Draw one small person or seat mark per individual. Use labelled, smoothly curved SVG paths with clear endpoints, space for labels and distinct route styles. Show filled and remaining places at each shelter. Clicking or focusing a family links the corresponding queue row, route and shelter. Selecting a shelter shows its update age, accessibility, availability and current requests. Avoid overlapping paths and text. Calculate paths from actual layout and data on resize.
- The signature interaction is the transition from **5 of 7 matched** to **7 of 7 matched**. First move the group of three to B, then fit the two pairs at A. Animate route changes and occupancy with a short stagger, finishing within 1.2 seconds. Keep stable positions and disabled duplicate actions while computing. Display the explanation “Moving the family of three to B leaves four places together at A.” Generate the explanation from actual changes. Use a restrained success state. No confetti. A clear compare control lets the viewer replay the two proposals until confirmation.
- At 390px and 360px keep the result and action visible, simplify the route drawing, stack family rows and use a bottom sheet for details. No horizontal scroll. Provide a text/list alternative to the diagram, keyboard navigation, focus management, accessible status announcements, reduced motion and touch targets around 44px. Respect slow connections, retries, empty states, validation, loading and stale data. Never show an operation as confirmed while the server has not acknowledged it.

## 3. Implement the actual decision

Seed a fresh demo with three consenting, equally prioritised families, two open family shelters, no existing holds and fresh timestamps. Use these fictional times in minutes.

| Request | People | A · Lantern House | B · Neem Hall |
|---|---:|---:|---:|
| F01 | 3 | 4 | 7 |
| F02 | 2 | 3 | 10 |
| F03 | 2 | 5 | 11 |

A has 4 available places. B has 3. Start in request-order nearest-fit mode. F01 goes to A, F02 to B, F03 remains unmatched. One place remains at each site. The two places cannot accommodate a pair together. Joint planning sends F01 to B and F02 plus F03 to A. All seven now have a proposed place. Distinguish proposed matches, caretaker-approved holds and actual arrivals at all times.

Implement a pure, deterministic server-side solver. Multiple families may share a shelter. Never split a family. Exclude closed, stale, unsuitable or inaccessible sites as applicable. Respect declined consent and locked assignments. For this small demo, exhaustively search feasible combinations including an unassigned option, with pruning or memoisation. Explicitly bound the input, for example at 8 families and 3 shelters, with visible validation. Rank plans by most people accommodated, then most complete families, then least total travel minutes across matched families, then stable identifiers. Explain unmatched cases and invite coordinator review. Keep human discretion and consent central. Document how scarcity, urgent needs and fairness would require operator-approved policies before field use.

Compute both proposals against the same snapshot. Never let preview mode mutate availability. Allow a coordinator to add and edit a pending request using a group count, fictional pickup zone, step-free access requirement and consent. Use a deterministic travel-time lookup for the demo zones. Recompute from fresh inputs. Include an alternative fixture where all seven do not fit even though some spaces remain. Do not hardcode the winning output.

## 4. Complete the workflow

- Coordinator selects a plan, reviews it and sends proposals for caretaker approval. A caretaker can open the same scenario in a second tab, switch shelters, accept or decline a request, refresh a capacity report, record a walk-in and confirm arrival. Clearly label the role switch as a demo convenience. Keep both views synced through real API state. Polling every few seconds while visible plus refresh after mutations is sufficient.
- When accepted, create a temporary hold with an expiry and a server-issued, single-use arrival code. Show the countdown. A caretaker uses the code to check in the group. Moving a held group to occupied must consume capacity exactly once. Handle cancellation, invalid codes, repeat check-in, decline and expiry. Use a server clock and an injectable test clock. Re-evaluate expiry on reads and writes. Database cleanup timers alone cannot enforce exact expiry.
- Include a small, clearly marked **Demo tools** drawer with Reset scenario, Record one walk-in at A, Simulate stale report, Advance demo clock and Test simultaneous claims. Each control must change real backend state, isolated to the current demo. Reset must restore the opening frame in one action. Do not move accepted or travelling groups silently. If a walk-in conflicts with committed space, flag for human resolution and pause new approvals.
- The walk-in demo starts before approval. One walk-in reduces A to three free places. Withdraw the outdated full-match proposal, show the shortfall, recompute and explain why at least one group still needs help. With groups 3, 2 and 2 and capacities 3 and 3, at most five people fit together. Offer a clear review action. Never invent an available shelter.
- For the concurrency demo, use an isolated fixture with two different requests of three people each competing for the last three places at one site. Fire two real concurrent approval calls against the same revision. Exactly one succeeds. The other returns a conflict, refreshes and shows an understandable reason. Display the actual result and backend revision. Separate this from a duplicate retry of the same action, which must be idempotent. Preserve the original scenario.
- Maintain a short activity history of meaningful events, actor, time and reason. Include a details drawer showing the current runtime, latest server request ID, applied rule and state version. Never render fabricated infrastructure telemetry.

## 5. Engineering and real AWS execution

Prefer React, TypeScript, Vite, Tailwind CSS, Lucide and a small motion library. Use Python with FastAPI, Pydantic, a Lambda adapter such as Mangum, and boto3. Choose compatible stable dependencies and commit lockfiles or pinned requirements. Prefer plain SVG for the schematic. Keep the solver, business rules, persistence and presentation separated. Use one implementation of the rules in both modes.

1. **Fast local mode.** Use a real FastAPI server and transactional SQLite persistence. Support Windows PowerShell and common Unix shells. After Node.js and Python prerequisites, provide root commands `npm run setup`, `npm run dev` and `npm run verify`. Use a portable bootstrap that creates a virtual environment, installs pinned dependencies and handles Windows executable paths. Start the API and frontend, seed the scenario, proxy API calls and print the URL. No AWS credentials or paid services required. Persist across refreshes. Keep independent visitors in isolated demo sessions and provide an explicit way to open the same scenario in another tab.
2. **AWS mode.** Include AWS SAM infrastructure for API Gateway, Python Lambda and a DynamoDB table, a working DynamoDB repository adapter, and an Amplify Hosting build specification for the React app. Configure the API URL and allowed origin explicitly. Provide a local SAM invocation or start-api path with DynamoDB Local, including a reproducible table setup, Docker networking and a smoke test against the actual Lambda handler. Demonstrate an actual planner request via AWS tooling where available. Running only Vite and SQLite does not demonstrate AWS. Keep the local mode working even when Docker, AWS credentials or a cloud account are unavailable.
3. **Atomic updates.** For this bounded demo, one versioned DynamoDB item per scenario is acceptable. Atomically condition every mutation on the expected version, persist idempotency keys and bounded event history and validate capacity at commit time. Avoid cross-session writes. Return a meaningful HTTP 409 on stale conflicting actions. Mirror these guarantees transactionally in SQLite. Test the DynamoDB implementation when a local emulator or authorised cloud environment is available.
4. **Privacy and deployment.** Use anonymous demo identifiers and synthetic data only. No Aadhaar, contact details, real family names or precise personal locations. Keep credentials server-side, include an example environment file, enforce validation and least-privilege IAM, restrict CORS and bound requests. Demo role switching is not production authentication. Keep public demo sessions isolated and explain limitations. Never expose credentials in screenshots. Do not create billable resources, publish a repository or deploy externally without permission. Prepare exact deploy, verify and teardown commands. Report unexecuted cloud checks honestly.

Prioritise demonstrable AWS functionality. If credentials are absent, use the authorised local SAM path where supported. Clearly distinguish “Local SQLite”, “SAM local” and “AWS deployed” by actual runtime. Optional Bedrock-assisted Hindi request extraction comes only after all acceptance checks pass and a real integration is available. Require review of extracted fields. Never use a language model for capacity calculations or admission decisions. Omit unfinished extras from the interface.

## 6. Evidence and quality gates

Implement and run a repeatable synthetic benchmark. If RaatSaathi_benchmark.py is present, read it as a reference. This brief also contains everything needed to reproduce it independently.

Enumerate three ordered family sizes from 2 through 4, two ordered capacities from 1 through 6 and each family's nearer shelter A or B. Both shelters are eligible. Each family must stay together. Count a case as successful only if everyone fits. Compare request-order nearest-fit, largest-family-first nearest-fit with stable ties, and exhaustive joint allocation. Use independent subset-sum feasibility checks. Expected totals are 7,776 cases, 2,064 feasible, 1,736 nearest-first successes, 1,944 largest-first successes and 2,064 joint successes. Investigate discrepancies. Derive the numbers in the UI from the executed benchmark output and label them synthetic. The improvement of 328 is a count of simulated cases. Never call it people rescued or a real-world improvement rate.

Before finishing, do the following.

- Run dependency installation, lint, type checking, production build, Python unit tests and API integration tests. Include no-split and capacity invariants, stale reports, inaccessible sites, no-fit scenarios, deterministic ties, conflicting approvals, idempotent retries, expiring holds, check-in, reset and independent sessions.
- Exercise the actual UI with Playwright or available browser tools. Check the opening state, Plan together, comparison replay, walk-in recovery, caretaker approval in a second tab, arrival, simultaneous claims and reset. Test 1440×900, 1366×768 and 390×844, plus 360px width. Inspect screenshots, adjust typography, spacing, contrast, route collisions, mobile overflow and focus behaviour, then retest. Check console and network errors. Report any unavailable test environment accurately.
- Open a fresh session and rehearse the recording. Verify every visible interactive element works. Remove dead links, disabled future features, lorem ipsum, mock badges, misleading success states and decorative clutter.
- Keep setup simple enough for a reviewer cloning the repository. If an installation or deployment step fails, troubleshoot it, finish independent work, and describe any remaining blocker precisely. Do not claim that a skipped test passed.

## 7. Leave a submission-ready repository

Deliver the full source, tests, seed data, executable benchmark, AWS configuration, example environment, working scripts and concise documentation.

- README.md with the problem, the exact demo flow, local setup, architecture, API, AWS usage, commands, known limitations and trade-offs. Include verified screenshots if available.
- DEMO.md with a timed 2 minute 40 second narration and screen actions. Start with the seven-place puzzle. Show the bad allocation, the fix, a capacity change, the real double-claim test, caretaker confirmation, actual AWS evidence and the benchmark. Keep the most important result within the first 30 seconds. Include reset instructions and a backup plan if cloud access fails.
- SUBMISSION.md with a short problem statement, solution, impact, differentiation, AWS role, limitations, AI tools actually used and third-party credits. Include a checklist for a public repository, a public or unlisted YouTube video under three minutes that opens signed out, and the write-up. No fictional links or fabricated testimonials.
- A short explanation of why the solver works, its complexity, concurrency guarantees and how the project could be piloted with operators. Cite sources for external facts and distinguish proposed operations from official systems.

Use these sources to verify event rules and operational context.

- https://www.wemakedevs.org/aws/winter
- https://www.wemakedevs.org/aws/winter/rules
- https://delhishelterboard.in/main/wp-content/uploads/2026/11/D-636-Winter-Action-Plan-2026-27.pdf

Your final response should give me the actual run command, the URL if running, what works, the verified test and benchmark results, the AWS execution evidence available, remaining limitations and exactly how to record the strongest demo. Build the application now and continue until the working product has been tested.
