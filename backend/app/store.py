"""Conditional persistence. Never share an uncommitted object between requests."""

import json
import os
import sqlite3
import time
from pathlib import Path


class SQLite:
    label = "Local SQLite"

    def __init__(self, path):
        self.path = path
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute(
                "CREATE TABLE IF NOT EXISTS scenarios (id TEXT PRIMARY KEY, version INTEGER, body TEXT)"
            )

    def connect(self):
        return sqlite3.connect(self.path, timeout=8)

    def read(self, sid):
        with self.connect() as db:
            row = db.execute("SELECT body FROM scenarios WHERE id=?", (sid,)).fetchone()
            return json.loads(row[0]) if row else None

    def save(self, sid, state, expected):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            payload = json.dumps(state)
            if expected is None:
                result = db.execute(
                    "INSERT OR IGNORE INTO scenarios VALUES (?,?,?)",
                    (sid, state["version"], payload),
                )
            else:
                result = db.execute(
                    "UPDATE scenarios SET version=?,body=? WHERE id=? AND version=?",
                    (state["version"], payload, sid, expected),
                )
            return result.rowcount == 1


class Dynamo:
    def __init__(self, name, endpoint=None):
        import boto3

        self.name = name
        self.label = (
            "SAM local"
            if os.getenv("AWS_SAM_LOCAL") == "true"
            else (
                "AWS deployed"
                if os.getenv("AWS_LAMBDA_FUNCTION_NAME") and not endpoint
                else "DynamoDB Local"
                if endpoint
                else "DynamoDB"
            )
        )
        options = {}
        if endpoint:
            options.update(
                aws_access_key_id="local",
                aws_secret_access_key="local",
                region_name="us-east-1",
                endpoint_url=endpoint,
            )
        self.client = boto3.client("dynamodb", **options)

    def read(self, sid):
        result = self.client.get_item(
            TableName=self.name, Key={"id": {"S": sid}}, ConsistentRead=True
        )
        return json.loads(result["Item"]["body"]["S"]) if "Item" in result else None

    def save(self, sid, state, expected):
        args = dict(
            TableName=self.name,
            Item={
                "id": {"S": sid},
                "rev": {"N": str(state["version"])},
                "body": {"S": json.dumps(state)},
                "cleanup": {"N": str(int(time.time()) + 86400)},
            },
            ConditionExpression="attribute_not_exists(id)",
        )
        if expected is not None:
            args.update(
                ConditionExpression="rev = :old",
                ExpressionAttributeValues={":old": {"N": str(expected)}},
            )
        try:
            self.client.put_item(**args)
            return True
        except self.client.exceptions.ConditionalCheckFailedException:
            return False


def repository():
    if os.getenv("TABLE_NAME"):
        return Dynamo(os.environ["TABLE_NAME"], os.getenv("DYNAMO_ENDPOINT") or None)
    return SQLite(os.getenv("SQLITE_PATH", ".local/scenarios.sqlite"))
