# Architecture and correctness

## Delhi geography and simulation boundary

The versioned scenario stores only the selected directory codes, synthetic pickups and an optional driving travel matrix. Directory contact fields have a separate read-only API. Route requests resolve a session, consenting family and configured slot to two coordinates. The OSRM adapter sends only these coordinates and the driving options to one server-configured HTTPS origin. It rejects redirects, caps response size, bounds the coordinate domain, deduplicates requests in a bounded cache and uses exact saved routes when available. The public FOSSGIS service is limited to the local single-process demo. An explicit geographic recalculation obtains provider times, then commits against the reviewed revision. The original allocation objective and committed holds stay in place.

Simulation proposals use a synchronous in-process event sink. There are no recipient fields, transport credentials, background delivery jobs or contact actions. The SAM execution role explicitly denies messaging and scheduling capabilities. The browser policy allows connections to the exact API host and permitted map images. Beat the fog compares a route estimate with the server-issued expiry locally. It never calls a mutation.

## One decision path

```mermaid
flowchart LR
  C[Coordinator] --> R[React dispatch board]
  K[Caretaker] --> R
  R -->|Vite proxy| F[FastAPI]
  R -->|Amplify hosted client| G[API Gateway HTTP API]
  G --> L[Lambda and Mangum]
  L --> F
  F --> D[Versioned scenario rules]
  D --> P[Whole-family solver]
  D --> Q{Repository}
  Q --> S[(SQLite WAL)]
  Q --> T[(DynamoDB)]
```

The frontend reads the server clock, scenario version, request ID, inventory, event history and two complete plans. The board uses a ResizeObserver to calculate route geometry, with one vector figure for each group member. Selecting the rule requests both alternatives again. Comparing plans changes only the local selection. Sending uses the reviewed revision and rule. The API recomputes the assignments from its own snapshot. An editor or reviewer holding a changed snapshot must reopen it.

A server-generated UUID in the URL fragment identifies the scenario. A bare URL starts a new one. The explicit caretaker link shares the same identifier. Each tab polls every four seconds while visible and refreshes when visible again. Writes wait for acknowledgement. A sequence number rejects out-of-order reads. The transport timeout is ten seconds. A failed response prompts a refresh because a write may already have committed.

## What the solver guarantees

The demo assumes equal priority and one indivisible group per request. Every zone has fictional per-shelter journey minutes in `backend/app/solver.py`. For each group we remove edges without consent, accessibility, suitability, timely reports or an open site. A caretaker decline blocks that pairing. Prior holds and occupancy consume actual places. Outstanding offers constrain preview space until accepted or withdrawn. A planner cannot move an active commitment.

For pending request index i and free-capacity vector c, consider leaving i unmatched and each feasible assignment to one site j. Subtract the whole group size from c[j] before visiting i+1. Each feasible allocation has exactly one such first choice, and each suffix solved recursively is itself feasible. Starting with the empty suffix, induction proves that minimizing the following tuple yields the best complete plan.

1. Negative number of people matched
2. Negative number of families matched
3. Sum of travel minutes, once per matched family
4. Assignment vector in stable request order with shelter IDs sorted and unmatched last

For n groups and m sites the search tree has at most (m+1)^n leaves. Memoization visits at most (n+1) × ∏(capacity[j]+1) states, trying at most m+1 choices per state. Copying a capacity vector costs O(m) and storing or comparing the tie-breaking suffix costs up to O(n). The service limits n to eight and m to three. Two sites ship with the fixture. The nearest baseline instead takes the closest feasible site at each step. The largest-first benchmark uses a stable descending size sort before that same greedy pass.

`benchmark.py` enumerates 3³ × 6² × 2³ ordered cases. The independent oracle forms all reachable sums of family sizes and checks whether one sum fits A while the complement fits B. This checks complete feasibility even when a method chooses a different assignment. The test suite also compares **all ranking criteria** against an independent enumeration over three sites. A failed expected count or capacity invariant aborts benchmark generation.

## Mutation and time semantics

| Transition | Capacity effect |
|---|---|
| Pending → offered | Send a reviewed proposal. Free inventory stays unchanged. |
| Offered → held | Revalidate eligibility, site and free places. Reserve the group for 600 seconds. Issue a six-digit code. |
| Held → arrived | Validate code, add the size to occupied and remove hold and code in the same write. |
| Cancel, decline or expire | Release the affected group and invalidate outstanding offers. Preserve other holds and arrivals. |
| Walk-in | Increase occupied, withdraw open offers and recompute. A negative balance pauses approvals until the caretaker confirms a departure or capacity recovers. |
| Report age reaches 900 seconds | Exclude the site and withdraw open offers. A new capacity report restores eligibility. |

Server time plus the session's demo offset drives expiry. Every load checks due transitions, including loads before a write. Expiry itself uses a conditional revision increment, so a racing action gets the latest snapshot or a conflict. Cleanup TTL is separate. All writes linearize at a conditional update, based on a server-time check at action evaluation. The prototype has no background notification worker.

Each scenario is a bounded JSON document with its version, 24 most recent events and 64 recent successful operation keys with payload fingerprints. SQLite uses WAL and a `BEGIN IMMEDIATE` transaction with a revision predicate. DynamoDB uses consistent reads and conditional `PutItem` on the same revision. A retried identical key returns current state without repeating the effect, including when two identical attempts race. Key reuse with another payload fails. After eviction the old revision still fails. Clients receive HTTP 409 for a stale different action. Reset preserves monotonic versions and recent keys. Other scenarios have independent IDs.

The claims fixture deliberately issues two overlapping offers at one site to exercise the final approval boundary. Browser promises launch two real HTTP calls from revision one. Only one update can replace revision one. The losing request receives 409. A new read shows revision two with zero remaining. The original board is outside this test.

## Limits and responsible pilot

A UUID link grants demo access to both roles. Codes are visible in the shared demo, so they illustrate lifecycle only. No personal fields, map coordinates, user contact channels, transport, emergency referrals or real facilities are integrated. Local SQLite data stays in the ignored workspace. The SAM table marks items for eventual cleanup one day after the last write. The deployment uses explicit origins and table-scoped access. A public endpoint would still need authorization, abuse controls and cost monitoring.

A pilot would start with shelter operators reviewing invented cases offline. Agree on eligibility, accessibility, report freshness, family consent and how to escalate a shortfall. Maximizing head count can disadvantage larger groups. Stable identifiers may repeatedly favor earlier requests. Operators would need to approve urgency rules, waiting-time protections, safety overrides and appeal paths. Shadow-test against anonymized decisions with appropriate approvals. Measure false availability, declined placements, travel burden, waiting time by group size and staff workload before considering live use. Add authenticated roles, restricted code visibility, retention controls, audited overrides, durable notification delivery and independent safety review.

Delhi's published winter plan describes seasonal shelter capacity and arrangements during cold waves. This fictional project has no agency affiliation. [DUSIB Winter Action Plan 2026–27, page 3](https://delhishelterboard.in/main/wp-content/uploads/2026/11/D-636-Winter-Action-Plan-2026-27.pdf)
