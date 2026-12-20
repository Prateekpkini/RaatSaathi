# Record in 2 minutes 40 seconds

For the Delhi map and Beat the fog release, use the [updated recording sequence](DELHI_DEMO.md). This original walkthrough remains available for the fictional overview fixture.

Record a browser window at 1440×900 or 1366×768 and a clean, enlarged terminal. Use the locally verified AWS path in [AWS.md](AWS.md). Start DynamoDB Local, then `npm run dev:dynamo`. Run `npm run aws:proof` in another terminal. Keep the result ready in case of a slow cold start. Use a fresh http://127.0.0.1:5173 tab. Hide bookmarks, the private fragment, account details, notifications and terminal history. Choose **Demo tools → Reset scenario** immediately before recording.

| Time | Screen action | Narration |
|---|---|---|
| 0:00–0:12 | Start on the populated board. Hover F03. Point to both unfilled slots. | “Seven people need shelter. Seven places are available. Why is one family still waiting? In this fictional Delhi cold wave, two spare places are at different shelters.” |
| 0:12–0:28 | Click **Plan together**. Trace the family of three to B and both pairs to A. Pause on 7 of 7. | “Nearest first sent the family of three to Lantern House. Watch what happens when we plan together. They go to Neem Hall. Both pairs now fit at Lantern House. All seven have a proposed place.” |
| 0:28–0:43 | **Compare nearest first** → **Plan together** → **Review & send**. Show the three destinations. Click **Send proposals**. | “The server checks whole families, consent, access and fresh reports. It maximizes people, then groups, then minimizes travel. I review the plan. Sending it asks each caretaker for approval.” |
| 0:43–0:59 | **Demo tools → Record one walk-in at A**. Open **Review shortfall**. | “A walk-in changes the answer before anyone approves. Both shelters now have three places. One takes three, the other takes two. The last place can't take a pair. The outdated proposals are withdrawn for human review.” |
| 0:59–1:16 | Close. **Demo tools → Test simultaneous claims**. Hold on the HTTP results and revision. | “What if two caretakers commit the same last three places? These are two real requests against one revision in an isolated scenario. One gets a hold. The other receives a conflict. The refreshed site has zero places left.” |
| 1:16–1:34 | Close. Reset. **Plan together → Review & send → Send proposals → Open caretaker view**. Select **B · Neem Hall** and **Accept**. | “Back to the original seven. I'll switch to the caretaker in a second tab. At Neem Hall, accepting the proposal reserves three places for ten minutes. Both tabs see the same server state.” |
| 1:34–1:52 | Read the demo code. **Confirm arrival**, enter the six digits and **Check in family**. Show 0 held, 3 occupied. | “This single-use code converts the hold into an arrival. The three places are counted once. Replaying the same action is safe, and an expired hold returns to the queue.” |
| 1:52–2:15 | Open **System details** to show DynamoDB Local. Switch to the clean terminal and run `npm run aws:proof`. Show both assignments, the consistent read and race results. | “Here is the AWS execution path on this laptop. The SAM CLI generates the API Gateway event. Python calls the actual Lambda handler. Boto3 stores a versioned document in DynamoDB Local. This consistent read verifies the change and retry. The conditional write prevents a second claim.” |
| 2:15–2:32 | Back to the board. Close details. Open **Synthetic benchmark**. | “Across 7,776 synthetic scenarios, an independent check found 2,064 where everyone could fit. Joint planning found all of them. That's 328 additional complete cases over nearest first, measured in simulation.” |
| 2:32–2:40 | Close, reset, **Plan together**, finish on 7 of 7. | “A coordinator sees the choice, a caretaker confirms capacity, and families stay together. Field use would need operator validation.” |

## Backup and recording checks

- For a retake, close extra tabs and use **Demo tools → Reset scenario**. Refreshing alone keeps the current session. A fresh bare URL creates a separate demo.
- If DynamoDB Local becomes unavailable, run `npm run dev` and record the same workflow with the **Local SQLite** label visible. Cut to your earlier genuine local SAM event and DynamoDB proof recording and describe it as a separate run. A previously recorded proof must come from this implementation. Keep the cloud account out of the recording.
- If using SAM containers, show the actual **SAM local** runtime and the HTTP smoke command instead. Only describe deployed services if you have deployed and verified them with permission.
- Check text contrast after video compression, speech volume and the last frame. Keep the export below three minutes. Verify the public or unlisted YouTube link signed out before submitting.
