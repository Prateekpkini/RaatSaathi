# RaatSaathi · Keeping families together on a cold night

**Delhi upgrade.** The same simulated plan can be replayed on a Leaflet map with 15 public DUSIB shelter records and OSRM driving estimates for synthetic pickups. Beat the fog compares a server-issued hold expiry with an eight-minute hypothetical delay. Reservations stay in the demo, and official contacts are read-only reference data. [Delhi demo sequence](DELHI_DEMO.md)

**Problem.** A family of two cannot use two places at different shelters. On a winter night a coordinator may have enough total places and still be unable to match everyone by sending each family to the closest available site. Delhi's published winter plan describes seasonal increases in shelter capacity and cold-wave arrangements. We use fictional shelters and invented travel times to explore one allocation problem in that setting. [DUSIB Winter Action Plan 2026–27, page 3](https://delhishelterboard.in/main/wp-content/uploads/2026/11/D-636-Winter-Action-Plan-2026-27.pdf)

**Solution.** RaatSaathi opens with seven people and seven places. Nearest-first planning leaves a pair waiting. One click reroutes the group of three and allows two intact pairs to share the larger site. Coordinators can compare routes, review consent and step-free access, and send proposals. Caretakers report changes, approve time-limited holds and check arrivals in with a single-use code. Conflicting reports trigger human review.

**What makes it different.** The illustrated dispatch board shows the cost of a decision one family at a time. The allocation engine also explains when no complete plan exists. A walk-in forces a new answer, and a live two-request race demonstrates the storage guarantee behind a hold.

**Measured result.** In 7,776 ordered synthetic cases, nearest first matched everyone in 1,736, largest first in 1,944 and joint planning in 2,064. An independent partition check confirmed every feasible case. The gain is 328 simulated cases over nearest first. Real-world effects remain unmeasured.

**AWS.** The AWS SAM CLI validates and packages the Python Lambda. It also generates an API Gateway event used in a local invocation of the Mangum handler. Boto3 conditional writes to DynamoDB Local enforce one winning approval per revision. Browser workflows were exercised against DynamoDB Local and SQLite. The infrastructure definition targets API Gateway, Lambda and DynamoDB with an Amplify Hosting build. Evidence is from local execution. Cloud deployment and the Docker-based SAM runtime are unverified.

**Scope.** Eight equally prioritized families, two seeded shelters, schematic routes and role switching for a fictional demonstration. A pilot would require operator-approved fairness and urgency rules, trusted capacity reporting, authenticated roles, privacy controls and safety validation.

**AI and credits.** OpenAI Codex assisted with implementation, design, testing and documentation. A deterministic Python solver makes the allocation decisions. The vector artwork and fixtures were created for this project. The frontend uses React, TypeScript, Vite, Manrope by the Manrope Project Authors under SIL OFL 1.1 and Lucide icons under ISC with Feather attribution. The API uses FastAPI, Pydantic, Uvicorn, Mangum, Boto3 and SQLite. Development uses AWS SAM CLI, DynamoDB Local, pytest, HTTPX, Ruff, ESLint, Prettier and Playwright. [Bundled notices](public/THIRD_PARTY_LICENSES.txt)

## Submission checklist

- [ ] Confirm registration, check-in, team eligibility and student verification on AWS Builder Center. Confirm all work and repository history meet the event period.
- [ ] After owner authorization, publish the full repository with setup, licenses, benchmark output and screenshots. Verify the link signed out and exclude credentials, private URLs, local databases and environment files.
- [ ] Record the [2:40 demo](DEMO.md), including AWS execution on screen. After authorization, upload to YouTube as public or unlisted, confirm duration under three minutes and play it while signed out.
- [ ] Submit the working repository link, video and short write-up once through the Winter Hacks form by the end of Sunday, 20 December 2026 IST. Save the submission confirmation.

[Winter Hacks schedule and judging criteria](https://www.wemakedevs.org/aws/winter) · [Eligibility, use of AI and submission rules](https://www.wemakedevs.org/aws/winter/rules)
