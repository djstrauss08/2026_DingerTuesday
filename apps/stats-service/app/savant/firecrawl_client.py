"""Minimal Firecrawl REST client (v1 scrape/map)."""

from __future__ import annotations

import os
from typing import Any

import httpx

FIRECRAWL_V1_BASE = "https://api.firecrawl.dev/v1"


def _api_key() -> str:
    key = os.environ.get("FIRECRAWL_API_KEY", "").strip()
    if not key:
        raise RuntimeError(
            "FIRECRAWL_API_KEY is not set. Export it or add it to a local .env (never commit keys)."
        )
    return key


def _headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {_api_key()}",
        "Content-Type": "application/json",
    }


def scrape_url(
    url: str,
    *,
    formats: list[str] | None = None,
    only_main_content: bool = False,
    timeout_s: float = 120.0,
) -> dict[str, Any]:
    """
    POST /v1/scrape — returns Firecrawl JSON (success, data, error, ...).
    """
    body: dict[str, Any] = {
        "url": url,
        "onlyMainContent": only_main_content,
    }
    if formats:
        body["formats"] = formats
    with httpx.Client(timeout=httpx.Timeout(timeout_s)) as client:
        r = client.post(f"{FIRECRAWL_V1_BASE}/scrape", headers=_headers(), json=body)
        r.raise_for_status()
        return r.json()


def map_site(
    url: str,
    *,
    limit: int = 5000,
    include_subdomains: bool = True,
    ignore_sitemap: bool = True,
    timeout_s: float = 300.0,
) -> dict[str, Any]:
    """
    POST /v1/map — discover URLs from a base URL.
    """
    body: dict[str, Any] = {
        "url": url,
        "limit": limit,
        "includeSubdomains": include_subdomains,
        "ignoreSitemap": ignore_sitemap,
    }
    with httpx.Client(timeout=httpx.Timeout(timeout_s)) as client:
        r = client.post(f"{FIRECRAWL_V1_BASE}/map", headers=_headers(), json=body)
        r.raise_for_status()
        return r.json()
