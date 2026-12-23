"""
CargoFit Official Python SDK (v2.2.0)
Connects ERP / WMS / TMS / Python data pipelines to CargoFit REST API or local MCP Server.
"""
from __future__ import annotations

import json
import time
import urllib.request
from urllib.parse import urlencode, urlsplit
from uuid import UUID
from dataclasses import dataclass, asdict
from typing import Any, Dict, List, Optional


@dataclass
class CargoItem:
    sku: str
    lengthMm: int
    widthMm: int
    heightMm: int
    weightKg: float
    quantity: int
    name: Optional[str] = None
    rotationPolicy: str = "upright"
    stackable: bool = True
    maxStackLayers: int = 0


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class CargoFitClient:
    """Lightweight zero-dependency Python client for CargoFit Container Load Planner."""

    def __init__(self, base_url: str, api_key: Optional[str] = None, timeout_sec: int = 30) -> None:
        url = urlsplit(base_url)
        if not url.hostname or url.username or url.password or url.query or url.fragment:
            raise ValueError("Invalid API host")
        if url.scheme != "https" and not (url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1", "::1"}):
            raise ValueError("Use HTTPS for remote API calls")
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.timeout_sec = timeout_sec

    def calculate_plan(
        self,
        container_id: str,
        products: List[CargoItem],
        strategy: str = "practical",
        mode: str = "mixed",
        clearance_mm: int = 10,
    ) -> Dict[str, Any]:
        payload = {
            "schema": "cargo-fit-api-v1.8",
            "containerId": container_id,
            "strategy": strategy,
            "mode": mode,
            "clearanceMm": clearance_mm,
            "products": [asdict(p) for p in products],
        }
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        req = urllib.request.Request(
            f"{self.base_url}/api/v1/plan",
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        with urllib.request.build_opener(_NoRedirect).open(req, timeout=self.timeout_sec) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def _batch_request(self, method: str, *, key: str = "", payload: Optional[dict] = None,
                       job_id: str = "", view: str = "status", timeout: Optional[float] = None) -> Dict[str, Any]:
        if not self.api_key:
            raise ValueError("Enterprise token required")
        headers = {"Authorization": f"Bearer {self.api_key}", "Accept": "application/json"}
        url = f"{self.base_url}/api/v1/jobs"
        data = None
        if method == "POST":
            headers["Content-Type"] = "application/json"
            headers["Idempotency-Key"] = str(UUID(key))
            data = json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
        else:
            if view not in {"status", "result", "audit"}:
                raise ValueError("Invalid job view")
            query = {"id": str(UUID(job_id))}
            if view != "status":
                query["view"] = view
            url += "?" + urlencode(query)
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        with urllib.request.build_opener(_NoRedirect).open(req, timeout=timeout or self.timeout_sec) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            if body.get("schema") != "cargo-fit-jobs-v1":
                raise ValueError("Unexpected job response")
            return body

    def submit_batch(self, orders: List[Dict[str, Any]], idempotency_key: str) -> Dict[str, Any]:
        """Generate and persist one UUID per batch before the first request. Reuse it for retries."""
        return self._batch_request("POST", key=idempotency_key, payload={"schema": "cargo-fit-jobs-v1", "orders": orders})

    def get_batch(self, job_id: str, view: str = "status") -> Dict[str, Any]:
        return self._batch_request("GET", job_id=job_id, view=view)

    def cancel_batch(self, job_id: str) -> Dict[str, Any]:
        return self._batch_request("DELETE", job_id=job_id)

    def wait_for_batch(self, job_id: str, timeout_sec: float = 240, poll_sec: float = 2) -> Dict[str, Any]:
        """Fetch the result after completion. A local timeout never cancels a server job."""
        if timeout_sec <= 0 or poll_sec <= 0:
            raise ValueError("Positive timeout and polling interval required")
        until = time.monotonic() + timeout_sec
        ready = False
        while True:
            remaining = until - time.monotonic()
            if remaining <= 0:
                raise TimeoutError("Job still pending or result not fetched")
            body = self._batch_request("GET", job_id=job_id, view="result" if ready else "status",
                                       timeout=min(self.timeout_sec, remaining))
            if ready:
                return body
            state = body["job"]["state"]
            if state == "completed":
                ready = True
                continue
            if state not in {"queued", "running"}:
                raise RuntimeError(f"CargoFit job {state}")
            time.sleep(min(poll_sec, max(0.0, until - time.monotonic())))
