"""Local DynamoDB provisioning and a planner exercise via Mangum or HTTP."""

import argparse
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import httpx
from backend.app.store import Dynamo

ENDPOINT = "http://127.0.0.1:8100"
TABLE = "RaatSaathiLocal"


def provision():
    db = Dynamo(TABLE, ENDPOINT)
    try:
        db.client.create_table(
            TableName=TABLE,
            BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=[{"AttributeName": "id", "AttributeType": "S"}],
            KeySchema=[{"AttributeName": "id", "KeyType": "HASH"}],
        )
    except db.client.exceptions.ResourceInUseException:
        pass
    db.client.get_waiter("table_exists").wait(
        TableName=TABLE, WaiterConfig={"Delay": 1, "MaxAttempts": 10}
    )
    print(f"DynamoDB Local ready at {ENDPOINT} | {TABLE}")
    return db


def direct(method, path, body=None):
    from backend.app.api import handler

    path, _, query = path.partition("?")
    event = {
        "version": "2.0",
        "rawPath": path,
        "rawQueryString": query,
        "headers": {"content-type": "application/json", "host": "localhost"},
        "requestContext": {
            "http": {"method": method, "path": path, "sourceIp": "127.0.0.1"}
        },
        "isBase64Encoded": False,
        "body": json.dumps(body or {}),
    }
    if path.endswith("/plan") and args.sam:
        print("Generating planner event with AWS SAM CLI")
        raw = subprocess.check_output(
            [
                args.sam,
                "local",
                "generate-event",
                "apigateway",
                "http-api-proxy",
                "--method",
                "POST",
                "--path",
                path.lstrip("/"),
                "--body",
                "{}",
            ],
            env={**os.environ, "SAM_CLI_TELEMETRY": "0"},
        )
        event = json.loads(raw)
        assert event["rawPath"] == path
    response = handler(event, None)
    return response["statusCode"], json.loads(response["body"])


def exercise(call):
    status, board = call("POST", "/api/sessions")
    assert status == 201, board
    route = "/api/sessions/" + board["id"]
    status, result = call("POST", route + "/plan")
    assert status == 200 and result["version"] == board["version"]
    for rule, expected in [("nearest", 5), ("joint", 7)]:
        proposal = result["plans"][rule]
        assert proposal["people"] == expected
        print(rule, proposal["people"], proposal["assigned"])
    print("Runtime:", result["runtime"], "| request:", result["requestId"])
    status, directory = call("GET", "/api/delhi/directory")
    assert status == 200 and len(directory) == 15
    assert all(
        "agencyEmail" not in entry and "agencyPhone" not in entry for entry in directory
    )
    status, drive = call("GET", route + "/routes/F01/117")
    assert (
        status == 200 and drive["saved"] and drive["geometry"]["type"] == "LineString"
    )
    print(
        "Directory:",
        len(directory),
        "| F01 to NS 117:",
        drive["meters"],
        "m |",
        drive["seconds"],
        "s",
    )
    send = dict(kind="send", key=str(uuid4()), mode="joint", version=board["version"])
    status, updated = call("POST", route + "/actions", send)
    assert status == 200 and updated["sent"] == "joint", updated
    assert "No message sent" in updated["events"][0]["message"]
    assert call("POST", route + "/actions", send)[1]["version"] == updated["version"]
    return board["id"]


def compete(call):
    status, fixture = call("POST", "/api/sessions?fixture=claims")
    assert status == 201
    route = "/api/sessions/" + fixture["id"]

    def accept(family):
        body = dict(
            kind="accept",
            key=str(uuid4()),
            version=fixture["version"],
            family=family,
            site="A",
        )
        return call("POST", route + "/actions", body)[0]

    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = sorted(pool.map(accept, ("F01", "F02")))
    assert codes == [200, 409], codes
    current = call("GET", route)[1]
    assert current["sites"]["A"]["held"] == 3 and current["version"] == 2
    print("Concurrent claims", codes, "| revision", current["version"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--sam", metavar="SAM_EXECUTABLE", help="Generate the planner event via SAM CLI"
    )
    parser.add_argument("--url", help="SAM local or deployed API root")
    parser.add_argument("--init", action="store_true", help="Create local table only")
    args = parser.parse_args()
    if args.url:

        def http(method, path, body=None):
            response = httpx.request(
                method, args.url.rstrip("/") + path, json=body, timeout=60
            )
            return response.status_code, response.json()

        exercise(http)
        compete(http)
    else:
        db = provision()
        if not args.init:
            os.environ.update(TABLE_NAME=TABLE, DYNAMO_ENDPOINT=ENDPOINT)
            print("Direct Python invocation | app.api.handler | HTTP API v2")
            sid = exercise(direct)
            record = db.read(sid)
            assert record["version"] == 2 and record["sent"] == "joint"
            print(
                "DynamoDB Local consistent read | revision",
                record["version"],
                "| retry deduplicated",
            )

            # Mangum needs an event loop in each worker thread.
            def worker(method, path, body=None):
                import asyncio
                from threading import current_thread, main_thread

                if current_thread() == main_thread():
                    return direct(method, path, body)
                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)
                try:
                    return direct(method, path, body)
                finally:
                    loop.close()

            compete(worker)
