# AWS execution and deployment

Run commands from the repository root after `npm run setup`. Use Node 22, Python 3.12, AWS CLI v2 and AWS SAM CLI. Only the final cloud section needs credentials and permission to create paid resources. Keep local testing in a separate terminal from any authenticated cloud work.

## Reproduce the local evidence

DynamoDB Local listens on port 8100. Use one of these two startup options.

**Docker Compose**

```sh
docker compose up -d dynamo
```

**Java 21 without Docker**

Download and extract the [AWS DynamoDB Local v3 archive](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.DownloadingAndRunning.html) into `.local/dynamo`. Start it in a separate terminal. The following works from the repository root with Java on PATH.

```sh
java "-Djava.library.path=.local/dynamo/DynamoDBLocal_lib" -jar .local/dynamo/DynamoDBLocal.jar -sharedDb -inMemory -disableTelemetry -port 8100
```

For this Windows workspace Java is also available at `C:\Program Files\Android\Android Studio\jbr\bin\java.exe`. In PowerShell invoke it with `&` and the quoted absolute path in place of `java`. Check port 8100 first if resuming the prepared workspace. The development database is in memory. Stop Java with Ctrl+C when finished.

Install SAM CLI on PATH or in the optional project-local environment below. Local proof uses the latter when present.

```powershell
python -m venv .local/sam
.local/sam/Scripts/python.exe -m pip install aws-sam-cli==1.175.0
$env:PATH = "$PWD\.local\sam\Scripts;$PWD\.venv\Scripts;$env:PATH"
$env:SAM_CLI_TELEMETRY = "0"
$env:AWS_EC2_METADATA_DISABLED = "true"
$env:AWS_DEFAULT_REGION = "us-east-1"
```

Unix equivalent for the optional local SAM install

```sh
python3 -m venv .local/sam
.local/sam/bin/python -m pip install aws-sam-cli==1.175.0
export PATH="$PWD/.local/sam/bin:$PWD/.venv/bin:$PATH"
export SAM_CLI_TELEMETRY=0 AWS_EC2_METADATA_DISABLED=true AWS_DEFAULT_REGION=us-east-1
```

```sh
sam validate --lint
sam build
npm run aws:proof
npm run dev:dynamo
```

`aws:proof` creates or reuses `RaatSaathiLocal` with string partition key `id`, makes a new session, asks SAM CLI to generate an HTTP API v2 event for its actual planner URL, and invokes `app.api.handler` directly in Python via Mangum. It prints both assignments and the request ID, sends and retries one plan, verifies a consistent DynamoDB read and races approvals from two threads. The handler uses local dummy credentials scoped to the local endpoint. `npm run aws:smoke` supplies its own HTTP API v2 event if SAM is unavailable. `dev:dynamo` serves the FastAPI app directly with DynamoDB Local and shows that runtime in the header. Stop any other dev server first.

For an independent read with AWS CLI, use a disposable local PowerShell terminal with synthetic environment values.

```powershell
$env:AWS_ACCESS_KEY_ID="local"
$env:AWS_SECRET_ACCESS_KEY="local"
aws dynamodb scan --table-name RaatSaathiLocal --projection-expression rev --endpoint-url http://127.0.0.1:8100 --region us-east-1 --no-cli-pager
```

## Run the Lambda container locally

Docker is required for this route. Use the Compose startup above, which exposes DynamoDB to Lambda at `http://dynamo:8000` on `raat-local`. Use SAM CLI on PATH. Set local dummy credentials as above in the SAM terminal. Unix users can set `export AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_DEFAULT_REGION=us-east-1`.

```sh
sam build
sam local start-api --docker-network raat-local --env-vars sam-local.json --host 127.0.0.1 --port 3000
```

In another terminal use the following PowerShell commands. Provisioning the table before the first HTTP request is sufficient.

```powershell
.venv/Scripts/python.exe -m scripts.smoke --init
.venv/Scripts/python.exe -m scripts.smoke --url http://127.0.0.1:3000
$env:VITE_API_URL="http://127.0.0.1:3000"
npm exec vite
```

On Unix substitute `.venv/bin/python` and `export VITE_API_URL=http://127.0.0.1:3000`. Open http://127.0.0.1:5173. The SAM environment flag selects the **SAM local** label. Allow time for the first runtime image download. Stop the processes, close the temporary terminals and use `docker compose down` to remove the local network and ephemeral database. [SAM local start-api reference](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-cli-command-reference-sam-local-start-api.html)

## Cloud deployment after explicit authorization

The commands below create a public demo and can incur costs. Use a clean PowerShell session with an authorized AWS profile, SAM on PATH, AWS CLI v2 and Python 3.12. Confirm the intended account privately. List hosting apps and stacks before creating anything. Reuse the verified RaatSaathi app and stack if they exist. Record their IDs and latest working release before updating.

```powershell
$env:AWS_DEFAULT_REGION = "ap-south-1"
$region = $env:AWS_DEFAULT_REGION
$stack = "raatsaathi-demo"
aws sts get-caller-identity
aws amplify list-apps --query "apps[].{Name:name,AppId:appId,Repository:repository}"
aws cloudformation list-stacks --stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE --query "StackSummaries[].StackName"
npm run verify
sam validate --lint
sam build
$hosting = (aws amplify create-app --name $stack --platform WEB --output json | ConvertFrom-Json).app
$appId = $hosting.appId
$origin = "https://main.$($hosting.defaultDomain)"
aws amplify create-branch --app-id $appId --branch-name main --no-enable-auto-build
sam deploy --stack-name $stack --region $region --capabilities CAPABILITY_IAM --resolve-s3 --parameter-overrides "AllowedOrigin=$origin" --confirm-changeset
$api = aws cloudformation describe-stacks --stack-name $stack --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text
$env:VITE_API_URL = $api
$env:RAATSAATHI_REVISION = (git rev-parse HEAD)
npm run build:hosting
aws amplify update-app --app-id $appId --custom-headers file://.local/amplify-headers.yml --query "app.appId"
Compress-Archive -Path dist/* -DestinationPath .local/site.zip -Force
$job = aws amplify create-deployment --app-id $appId --branch-name main --output json | ConvertFrom-Json
Invoke-WebRequest -Uri $job.zipUploadUrl -Method Put -InFile .local/site.zip -ContentType application/zip | Out-Null
aws amplify start-deployment --app-id $appId --branch-name main --job-id $job.jobId
aws amplify get-job --app-id $appId --branch-name main --job-id $job.jobId --query "job.summary.status"
```

Check each command for success before proceeding. Wait for `SUCCEED`, then verify.

```powershell
.venv/Scripts/python.exe -m scripts.smoke --url $api
Invoke-WebRequest -Method Options -Uri "$api/api/sessions" -Headers @{Origin=$origin; "Access-Control-Request-Method"="POST"; "Access-Control-Request-Headers"="content-type"} | Select-Object -ExpandProperty Headers
Start-Process $origin
```

The preflight must allow the Amplify origin. Check `/release.json` against the Git SHA. Exercise **AWS deployed**, the planner, all three Delhi routes, Beat the fog and a caretaker handoff. Check that the response CSP contains the exact API origin and the OSM tile origin. Avoid recording account information or presigned URLs.

For an existing GitHub-connected app, inspect `aws amplify list-branches --app-id $appId` and auto-branch settings, set `VITE_API_URL` to the stack output, apply the generated headers and build exactly one verified branch revision. The repository `amplify.yml` uses Node 22, the lockfile and the checked-in benchmark. Client navigation uses the root document, query and fragment. No catch-all rewrite is needed, so a missing JavaScript, GeoJSON or API path cannot resolve to the index as a successful request. [Amplify create-deployment](https://docs.aws.amazon.com/cli/latest/reference/amplify/create-deployment.html) · [Amplify update-app](https://docs.aws.amazon.com/cli/latest/reference/amplify/update-app.html)

The Lambda uses the six saved routes by default. Configure the optional SAM `RouteService` parameter with an authorized dedicated HTTPS OSRM server for edited pickups and alternate shelters. The public FOSSGIS demo host is refused in Lambda. An unavailable uncached journey produces a visible failure while the overview and reservations remain functional.

For a rollback, redeploy the previous successful hosting artifact or rebuild its recorded Git SHA. Restore its API origin and CSP if they changed. Use a reviewed SAM change set from that release to roll back Lambda code while retaining the DynamoDB table. Recheck the 5-to-7 plan and conditional claim before recording.

### Teardown

After verifying the specific demo identifiers, run the following with the same region and profile. This removes the demo and its scenario data. SAM may retain its shared packaging bucket for other projects.

```powershell
aws amplify delete-app --app-id $appId
sam delete --stack-name $stack --region $region
aws cloudformation list-stacks --stack-status-filter DELETE_COMPLETE --query "StackSummaries[?StackName=='raatsaathi-demo'].StackStatus"
Remove-Item Env:\VITE_API_URL
```

The SAM execution role has GetItem and PutItem on the scenario table plus Lambda logging. The template sets API throttling, seven-day log retention, a 24-hour cleanup target on last write and no demo endpoint override. A real deployment needs identity controls and abuse prevention before handling anything beyond fictional data.
