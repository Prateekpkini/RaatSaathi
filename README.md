# RaatSaathi

Seven people need shelter. Seven places are available. Why is one family still waiting?

RaatSaathi is an interactive Delhi winter-night dispatch simulation for coordinators and caretakers. Two spare places in different buildings cannot accommodate a pair together. **Plan together** checks every feasible whole-family assignment on the server and shows how one different choice can fit all seven. The shelters, pickup zones, journey times and requests are fictional.

![Opening board with two proposed routes and one waiting family](docs/opening-1366.png)

## Delhi map and Beat the fog

Switch between **Overview**, **Delhi map** and **List** without changing the plan. The map shows all 15 source-linked family shelter records and uses NS 113 and NS 117 for the two default demo slots. Pick a family to see the route, distance, ETA in IST, turn instructions and the simulated van replay. Directory capacity and simulated vacancies are shown separately. Official contacts are collapsed read-only text loaded on demand. Proposals and holds stay inside the demo and never contact a shelter.

Use **Recalculate with road times** for the optional road-based allocation. The original 5-to-7 puzzle and benchmark keep fixture times. For a pending family choose **Move pickup** and confirm a synthetic public point on the map. With an active hold, **Fog delay +8 min** changes only the arrival estimate. The hold expiry and destination stay the same.

The default road data is a snapshot of six verified OSRM drives. A single local development process can also request new routes from the FOSSGIS demo service at no more than one request per second. Set `RAATSAATHI_DEMO_ROUTING=0` for saved-only use. Production uses saved routes unless the stack has a dedicated HTTPS OSRM endpoint. Unavailable routes and street tiles leave the overview and allocation usable. See the [updated recording sequence](DELHI_DEMO.md) and [AWS release instructions](AWS.md).

Directory provenance comes from [DUSIB’s family shelter directory](https://delhishelterboard.in/occupancy-report/index-ag2.php) and [official shelter map](https://delhishelterboard.in/night-shelter/map/). Road data is © OpenStreetMap contributors under [ODbL](https://www.openstreetmap.org/copyright). The six saved journeys came from the [FOSSGIS OSRM service](https://routing.openstreetmap.de/about.html) on the date recorded with each route. Leaflet renders the [standard OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) without prefetching a city-wide map.

[Delhi laptop view](docs/delhi-map-1366.png) · [Delhi mobile view](docs/delhi-map-390.png)

## Run locally

Use Node.js 22 with npm and Python 3.12 with pip and venv. Run from the repository root in PowerShell or a Unix shell.

```sh
npm run setup
npm run dev
```

Open **[http://127.0.0.1:5173](http://127.0.0.1:5173)**. The bootstrap creates `.venv`, installs pinned Python dependencies, runs `npm ci` and regenerates the synthetic benchmark. Use `PYTHON` to select an interpreter if your platform default differs. On Windows, `npm.cmd` works in shells that restrict PowerShell scripts. The first install needs internet access. Local operation uses bundled fonts and vectors, Vite on port 5173 and FastAPI on loopback port 8000. SQLite persists in `.local/scenarios.sqlite`. Stop the dev server with Ctrl+C. Restart it after Python edits.

A bare URL creates a fresh server session. Refresh preserves the private URL fragment and session state. **Caretaker in new tab** explicitly shares that scenario. Demo roles grant access to both views. Treat a shared link like a demo access key.

## Rehearse the puzzle

1. The nearest-first proposal sends F01 (3) to A in four minutes and F02 (2) to B in ten. F03 (2) waits. Focus or hover a family, inspect either building, or switch to **List view**.
2. Select **Plan together**. F01 goes to B in seven minutes. F02 and F03 go to A in three and five minutes. **Compare nearest first** replays the choice. Previewing consumes zero places.
3. Choose **Review & send → Send proposals**. Before approval, use **Demo tools → Record one walk-in at A**. The server withdraws offers. With three places at each site, at most five people fit. Review the shortfall.
4. **Test simultaneous claims** sends two real requests for three places against the same revision in an isolated scenario. Look for one HTTP 200, one 409 and zero remaining.
5. Reset and plan again. Send proposals, open the caretaker view, choose **B · Neem Hall** and accept F01. Use the displayed six-digit code to confirm arrival. The coordinator sees the hold, then the arrival. The two other proposals remain available at A.
6. Try declining, cancelling, adding or editing a pending request, simulating an overdue report, refreshing it in the caretaker desk and advancing the clock. The step-free fixture restricts eligible matches to A. **Reset scenario** restores the seven-person puzzle in one action, including fresh capacity reports.

![Joint allocation on a desktop display](docs/joint-1440.png)

[Mobile opening](docs/opening-390.png) · [360px joint plan](docs/joint-360.png) · [Recording script](DEMO.md) · [Submission text](SUBMISSION.md)

## Quality checks

```sh
npm run verify
npx playwright install chromium --only-shell
npm run e2e
```

`verify` runs ESLint, Ruff, Python tests, exhaustive synthetic checks, TypeScript and the production Vite build. Playwright starts separate local services so the review app can stay open on port 5173. SQLite tests use ports 5174 and 8001. Set `DYNAMO_TEST=1` with the emulator running on 8100 to test DynamoDB Local on ports 5175 and 8002. On Linux, install browser system dependencies if prompted. Set `CAPTURE=1` to refresh the eight opening and joint screenshots under `docs/`.

`npm run benchmark` independently enumerates 7,776 ordered synthetic cases and regenerates [the board's evidence](src/benchmark.json). A subset-sum oracle found 2,064 cases with a complete solution.

| Method | All three families matched |
| --- | ---: |
| Request-order nearest first | 1,736 |
| Largest family first, stable ties | 1,944 |
| Joint planning | 2,064 |

The difference of **328** is a count of synthetic cases. No field outcomes have been measured. See [the algorithm and concurrency argument](ARCHITECTURE.md).

## Runtime and API

React, TypeScript, custom SVG and CSS drive the client. FastAPI validates requests with Pydantic and uses a pure memoized solver. Each request returns a scenario revision, server time, request ID, sites, families, events and both plan projections. Successful actions also return the current snapshot. The latest 64 operation keys and 24 activity events are retained. A visible tab refreshes every four seconds.

| Method and path | Purpose |
| --- | --- |
| `POST /api/sessions` | New anonymous scenario. Optional `?fixture=claims` creates the isolated contention test. |
| `GET /api/sessions/{id}` | Refresh state, including due expiry and stale reports. |
| `POST /api/sessions/{id}/plan` | Recompute nearest and joint previews at one revision. |
| `POST /api/sessions/{id}/actions` | Validate and conditionally commit a mutation. |
| `GET /api/delhi/directory` | Return the 15 validated directory records without contact fields. |
| `GET /api/delhi/directory/{code}/reference` | Read-only official agency and control-room reference. |
| `GET /api/sessions/{id}/routes/{family}/{code}` | Get verified driving geometry from the current simulated pickup to a configured directory site. |

Every action includes `kind`, a fresh UUID `key` per logical operation, and the integer `version` just reviewed. Retries reuse the exact body. The API rejects stale conflicting mutations with 409, invalid inputs with 422 and bodies over 4 KiB with 413. A missing scenario returns 404.

| Action | Additional fields |
| --- | --- |
| `add`, `edit` | `entry` with integer `size` 1–8, a `zone` from the snapshot, booleans `access` and `consent`. Edit requires `family`. |
| `send` | `mode` equal to `nearest` or `joint` |
| `accept`, `decline`, `cancel`, `arrive` | `family` and `site`. Arrival also needs `code` as a six-digit string. |
| `walk`, `refresh`, `stale`, `resolve` | `site` equal to A or B |
| `reset`, `limited`, `advance` | Reset, replace with the step-free fixture or advance by 601 seconds |
| `pickup`, `destination` | Change a pending family’s synthetic `point` in longitude, latitude order or map a demo `site` to a directory `shelter` code. |
| `road-times`, `fixture-times` | Calculate a geographic travel matrix or restore the original allocation timings. |

## AWS track

[The deployment guide](AWS.md) covers SAM, DynamoDB Local, the Lambda smoke test, Amplify, verification and teardown. With DynamoDB Local on 8100 and SAM CLI installed, run `npm run aws:proof` for a generated API Gateway planner event through the Python handler, then `npm run dev:dynamo` to use local DynamoDB from the UI. Stop the SQLite dev server first. A normal `npm run dev` requires no AWS account.

The verified path includes SAM template lint and build, direct Mangum invocation using a SAM-generated event, DynamoDB Local read-back, duplicate retry and concurrent approvals. Docker-based SAM execution and cloud deployment remain unverified. `.env.example` documents the frontend API override. Keep credentials out of Vite environment variables.

## Scope

This hackathon simulation assumes equal priority, up to eight families and three sites, with two sites provided. Reports become stale after 15 minutes and holds expire after 10. Journey times are schematic. The role switch, link access and visible test codes are for demonstration. A real pilot needs authenticated roles, operator-defined urgency and fairness policies, accessibility validation and a human escalation process. [Architecture and pilot considerations](ARCHITECTURE.md) · [Attribution](SUBMISSION.md) · [Third-party licenses](public/THIRD_PARTY_LICENSES.txt)
