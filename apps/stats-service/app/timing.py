"""Light-weight per-request timing for stats service (logs + optional response payload)."""

from __future__ import annotations

import json
import logging
import os
import time
from contextlib import contextmanager
from typing import Any, Iterator

logger = logging.getLogger(__name__)

_ENABLED = os.environ.get("STATS_TIMING", "").lower() in ("1", "true", "yes")


class RequestTimer:
    def __init__(self) -> None:
        self._marks: dict[str, float] = {}
        self._spans: list[dict[str, Any]] = []
        self._started = time.perf_counter()

    def start(self, name: str) -> None:
        self._marks[name] = time.perf_counter()

    def end(self, name: str) -> float:
        start = self._marks.pop(name, None)
        if start is None:
            return 0.0
        dur_ms = round((time.perf_counter() - start) * 1000, 2)
        self._spans.append({"name": name, "durMs": dur_ms})
        return dur_ms

    @contextmanager
    def span(self, name: str) -> Iterator[None]:
        self.start(name)
        try:
            yield
        finally:
            self.end(name)

    def to_dict(self) -> dict[str, float]:
        out: dict[str, float] = {}
        for s in self._spans:
            out[str(s["name"])] = float(s["durMs"])
        out["wallMs"] = round((time.perf_counter() - self._started) * 1000, 2)
        return out

    def log_json(self, endpoint: str, extra: dict[str, Any] | None = None) -> None:
        if not _ENABLED:
            return
        payload = {"endpoint": endpoint, "timingsMs": self.to_dict()}
        if extra:
            payload.update(extra)
        logger.info("stats_timing %s", json.dumps(payload, default=str))


def timing_enabled() -> bool:
    return _ENABLED

