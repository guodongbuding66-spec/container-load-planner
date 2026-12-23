"""Runs only inside scripts/enterprise-job-smoke.mjs against an ephemeral loopback server."""
import os
import sys
import uuid
from pathlib import Path
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sdk" / "python"))
from cargofit_client import CargoFitClient

url = os.environ["QA_API_URL"]
assert url.startswith("http://127.0.0.1:")
client = CargoFitClient(url, os.environ["QA_API_TOKEN"])
line = dict(sku="A", lengthMm=4300, widthMm=1800, heightMm=1500, cartons=2, grossKg=2000)
orders = [
    dict(reference="A", containerId="20gp", maxContainers=2, lines=[line]),
    dict(reference="B", containerId="40hq", maxContainers=2, stackMode="auto", lines=[
        dict(line, sku="PART", lengthMm=2000, widthMm=1000, kit="KIT", part="1/2", pallets=1),
        dict(line, sku="PART", lengthMm=1500, widthMm=400, heightMm=200, kit="KIT", part="2/2", grossKg=20),
    ]),
]
key = str(uuid.uuid4())
created = client.submit_batch(orders, key)
job = created["job"]["id"]
assert created["remaining"] == 0
replay = client.submit_batch(orders, key)
assert replay["job"]["id"] == job and replay["replayed"]
body = client.wait_for_batch(job, timeout_sec=40, poll_sec=0.2)
assert body["job"]["state"] == "completed" and body["job"]["progress"] == 100
a, b = body["result"]
assert a["assignedCartons"] == 2 and len(a["loads"]) == 2
assert b["assignedCartons"] == 4 and b["loads"][0]["kits"] == [{"kit": "KIT", "sets": 2}]
assert sum(len(c["moves"]) for c in b["loads"]) == 3
for container in a["loads"] + b["loads"]:
    moves = container["moves"]
    expected = list(range(1, len(moves) + 1))
    for field in ["load", "unload"]:
        assert sorted(m[field] for m in moves) == expected
    assert sum(m["cartons"] for m in moves) == container["cartons"]
    assert all(m["positionMm"][2] == 0 for m in moves if m["pallet"])
assert [e["state"] for e in client.get_batch(job, "audit")["events"]] == ["queued", "running", "completed"]
try:
    client.submit_batch(orders, str(uuid.uuid4()))
except HTTPError as error:
    assert error.code == 429
else:
    raise AssertionError("Quota exhaustion not enforced")
print("PASS Python SDK, retry, real solver thread, two orders, three containers, access sequence, audit and 429")
