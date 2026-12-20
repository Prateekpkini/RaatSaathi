# Record the Delhi upgrade in 2 minutes 40 seconds

Use a clean 1440×900 browser at the verified release URL, or the locally verified DynamoDB demo at http://127.0.0.1:5173. Choose **Demo tools → Reset scenario**. Open a clean terminal with `npm run aws:proof` ready. Hide the session fragment and account details. Keep the recording in the simulation.

| Time | Screen action | Narration |
|---|---|---|
| 0:00–0:25 | Start on **Overview**. Point to the waiting pair and the single open place at each fictional site. Click **Plan together**. | “Seven people, seven places, and one family waiting. Moving the group of three to B lets both pairs share A. All seven stay together.” |
| 0:25–0:55 | Open **Delhi map**. Select F01, open **Directions**, then close and **Replay van**. Click the clustered NS 117 marker and open its reference record. | “The same plan can be replayed in Delhi. These are public DUSIB directory pins and OSRM driving routes for synthetic pickups. The trip to NS 117 is about 4.7 kilometres. Capacity, placement and arrival are simulations.” |
| 0:55–1:18 | Close reference. **Review & send → Send proposals → Open caretaker view**. Select **B · Neem Hall**, accept F01, and open its **View route**. | “The home for this reservation is a versioned demo record. No shelter receives a call, message or booking. This acceptance issues a ten-minute simulated hold.” |
| 1:18–1:45 | Show **Beat the fog**. Toggle **Fog delay +8 min**, point to the late margin, then show **Review alternatives**. | “The countdown comes from the server-issued expiry. We add eight minutes locally and the simulated van is now late. The toggle leaves the hold untouched. The coordinator still decides what to do.” |
| 1:45–2:04 | Return to coordinator. **Demo tools → Test simultaneous claims**. Point to HTTP 200, HTTP 409 and revision two. | “Two competing approvals arrive against one revision. One wins. The other is rejected. No places are overbooked.” |
| 2:04–2:28 | Show **System details**, then switch to the terminal and run `npm run aws:proof`. | “This is the actual Lambda handler running with DynamoDB Local. The response includes all 15 directory sites and the saved road journey. Conditional writes protect the same allocation and holds.” |
| 2:28–2:40 | Open **Synthetic benchmark** and return to Overview. | “Joint planning found all 2,064 feasible allocations in 7,776 synthetic cases. The directory and road replay leave that benchmark intact.” |

On a verified hosted release, show its HTTPS URL and **AWS deployed** runtime instead of presenting local execution as cloud evidence. If street tiles fail, keep **Overview** as the backup and show the route directions and saved estimate. If an edited pickup has no route, restore the default fixture to reproduce the six saved routes. Keep the output under three minutes.
