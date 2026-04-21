from __future__ import annotations

import logging
import os
import time
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Query
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter()

CRYPTOCOMPARE_NEWS_URL = "https://min-api.cryptocompare.com/data/v2/news/"
COINGECKO_NEWS_URL = "https://api.coingecko.com/api/v3/news"
NEWSAPI_EVERYTHING_URL = "https://newsapi.org/v2/everything"

NEWS_CACHE_TTL_SECONDS = 5 * 60
_news_cache: dict[str, Any] = {"expiresAt": 0.0, "items": None}


class NewsItem(BaseModel):
    title: str
    description: str
    url: str
    imageUrl: str
    source: str
    publishedAt: str
    category: str


def categorize_news(text: str) -> str:
    t = (text or "").lower()
    if "bitcoin" in t or " btc" in t or t.startswith("btc") or '"btc"' in t or "btc" in t:
        return "bitcoin"
    if "ethereum" in t or " eth" in t or t.startswith("eth") or "eth" in t:
        return "ethereum"
    if "nft" in t:
        return "nft"
    if "defi" in t:
        return "defi"
    if "regulation" in t or "regulated" in t:
        return "regulation"
    return "general"


def filter_news(
    news: list[NewsItem],
    search_term: Optional[str] = None,
    category: str = "all",
) -> list[NewsItem]:
    term = (search_term or "").strip().lower()
    cat = (category or "all").strip().lower()

    out: list[NewsItem] = []
    for item in news:
        if cat != "all" and item.category.lower() != cat:
            continue
        if term:
            hay = f"{item.title} {item.description}".lower()
            if term not in hay:
                continue
        out.append(item)
    return out


def get_static_news() -> list[NewsItem]:
    now = datetime.now(timezone.utc).isoformat()
    return [
        NewsItem(
            title="Bitcoin holds key support as traders await next catalyst",
            description="BTC remains range-bound while market participants watch for volatility around major macro data.",
            url="https://example.com/bitcoin-support",
            imageUrl="",
            source="Synapse News",
            publishedAt=now,
            category="bitcoin",
        ),
        NewsItem(
            title="Ethereum upgrade momentum boosts sentiment among developers",
            description="On-chain activity and ecosystem updates continue to support ETH optimism into the next quarter.",
            url="https://example.com/ethereum-momentum",
            imageUrl="",
            source="Synapse News",
            publishedAt=now,
            category="ethereum",
        ),
        NewsItem(
            title="DeFi liquidity recovery signals renewed risk appetite",
            description="DeFi TVL and stablecoin flows show signs of stabilization after a choppy period.",
            url="https://example.com/defi-recovery",
            imageUrl="",
            source="Synapse News",
            publishedAt=now,
            category="defi",
        ),
        NewsItem(
            title="Regulation headlines raise compliance focus across exchanges",
            description="Market participants are watching proposed rule changes and enforcement timelines closely.",
            url="https://example.com/regulation-focus",
            imageUrl="",
            source="Synapse News",
            publishedAt=now,
            category="regulation",
        ),
        NewsItem(
            title="NFTs show selective strength as blue-chip collections outperform",
            description="Trade volumes vary by collection, while broader interest remains cautious but improving.",
            url="https://example.com/nft-selective-strength",
            imageUrl="",
            source="Synapse News",
            publishedAt=now,
            category="nft",
        ),
    ]


def _to_iso8601(value: Any) -> str:
    """
    Convert various API timestamp formats into ISO-8601 UTC strings.
    If parsing fails, return "now" as a safe fallback.
    """
    if value is None:
        return datetime.now(timezone.utc).isoformat()
    if isinstance(value, (int, float)):
        # Could be epoch seconds or milliseconds.
        ts = float(value)
        if ts > 10_000_000_000:  # milliseconds
            ts /= 1000.0
        try:
            return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()
        except Exception:
            return datetime.now(timezone.utc).isoformat()
    if isinstance(value, str):
        v = value.strip()
        if not v:
            return datetime.now(timezone.utc).isoformat()
        try:
            # Handle common "Z" suffix
            if v.endswith("Z"):
                v = v[:-1] + "+00:00"
            return datetime.fromisoformat(v).astimezone(timezone.utc).isoformat()
        except Exception:
            return datetime.now(timezone.utc).isoformat()
    return datetime.now(timezone.utc).isoformat()


def _safe_str(x: Any) -> str:
    return "" if x is None else str(x)


async def _fetch_json(url: str, *, params: Optional[dict[str, Any]] = None, headers: Optional[dict[str, str]] = None) -> Any:
    timeout = httpx.Timeout(connect=5.0, read=10.0, write=10.0, pool=10.0)
    async with httpx.AsyncClient(timeout=timeout, headers=headers) as client:
        resp = await client.get(url, params=params)
        resp.raise_for_status()
        return resp.json()


async def fetch_cryptocompare_news(max_results: int) -> list[NewsItem]:
    # Cryptocompare supports categories but the exact parameter set can differ by deployment.
    # We call the base endpoint and rely on defensive parsing + fallback.
    payload = await _fetch_json(CRYPTOCOMPARE_NEWS_URL, params={"limit": max_results})
    data = payload.get("Data") or payload.get("data") or []
    items: list[NewsItem] = []
    for raw in data[:max_results]:
        title = _safe_str(raw.get("title") or raw.get("headline"))
        description = _safe_str(raw.get("body") or raw.get("description") or raw.get("summary"))
        url = _safe_str(raw.get("url") or raw.get("link"))
        image_url = _safe_str(raw.get("imageUrl") or raw.get("imageurl") or raw.get("image"))
        source = _safe_str(raw.get("source") or raw.get("sourceName") or raw.get("author") or "CryptoCompare")
        published_at = _to_iso8601(raw.get("published_on") or raw.get("publishedAt") or raw.get("published_on_utc"))
        combined = f"{title} {description}"
        items.append(
            NewsItem(
                title=title,
                description=description,
                url=url,
                imageUrl=image_url,
                source=source,
                publishedAt=published_at,
                category=categorize_news(combined),
            )
        )
    return items


async def fetch_coingecko_news(max_results: int) -> list[NewsItem]:
    data = await _fetch_json(COINGECKO_NEWS_URL)
    if not isinstance(data, list):
        return []

    items: list[NewsItem] = []
    for raw in data[:max_results]:
        title = _safe_str(raw.get("title"))
        description = _safe_str(raw.get("description") or raw.get("subtitle") or raw.get("summary"))
        url = _safe_str(raw.get("url") or raw.get("link"))
        image_url = _safe_str(raw.get("imageUrl") or raw.get("image_url") or raw.get("image") or "")
        source = _safe_str(raw.get("source") or "CoinGecko")
        published_at = _to_iso8601(raw.get("published_at") or raw.get("publishedAt") or raw.get("time_published"))
        combined = f"{title} {description}"
        items.append(
            NewsItem(
                title=title,
                description=description,
                url=url,
                imageUrl=image_url,
                source=source,
                publishedAt=published_at,
                category=categorize_news(combined),
            )
        )
    return items


async def fetch_newsapi_news(max_results: int) -> list[NewsItem]:
    api_key = os.getenv("NEWSAPI_API_KEY") or os.getenv("NEWS_API_KEY") or ""
    if not api_key:
        return []

    params = {
        "q": "crypto OR bitcoin",
        "language": "en",
        "pageSize": max_results,
        "sortBy": "publishedAt",
    }
    headers = {"X-Api-Key": api_key}
    payload = await _fetch_json(NEWSAPI_EVERYTHING_URL, params=params, headers=headers)
    articles = payload.get("articles") or []
    if not isinstance(articles, list):
        return []

    items: list[NewsItem] = []
    for raw in articles[:max_results]:
        title = _safe_str(raw.get("title"))
        description = _safe_str(raw.get("description") or raw.get("content") or "")
        url = _safe_str(raw.get("url") or "")
        image_url = _safe_str(raw.get("urlToImage") or raw.get("imageUrl") or "")
        source = _safe_str((raw.get("source") or {}).get("name") or raw.get("source") or "NewsAPI")
        published_at = _to_iso8601(raw.get("publishedAt") or raw.get("published_at"))

        combined = f"{title} {description}"
        items.append(
            NewsItem(
                title=title,
                description=description,
                url=url,
                imageUrl=image_url,
                source=source,
                publishedAt=published_at,
                category=categorize_news(combined),
            )
        )
    return items


def _sort_by_published_desc(items: list[NewsItem]) -> list[NewsItem]:
    def key(x: NewsItem) -> float:
        try:
            dt = datetime.fromisoformat(x.publishedAt.replace("Z", "+00:00"))
            return dt.timestamp()
        except Exception:
            return 0.0

    return sorted(items, key=key, reverse=True)


async def fetch_all_news(max_results: int = 20) -> list[NewsItem]:
    now = time.time()
    cached = _news_cache.get("items")
    expires_at = float(_news_cache.get("expiresAt") or 0.0)
    if cached is not None and expires_at > now:
        return list(cached)[:max_results]

    errors: list[str] = []
    try:
        items = await fetch_cryptocompare_news(max_results=max_results)
        if items:
            items = _sort_by_published_desc(items)
            _news_cache["items"] = items
            _news_cache["expiresAt"] = time.time() + NEWS_CACHE_TTL_SECONDS
            return items
    except Exception as e:
        msg = f"CryptoCompare failed: {e}"
        logger.warning(msg)
        errors.append(msg)

    try:
        items = await fetch_coingecko_news(max_results=max_results)
        if items:
            items = _sort_by_published_desc(items)
            _news_cache["items"] = items
            _news_cache["expiresAt"] = time.time() + NEWS_CACHE_TTL_SECONDS
            return items
    except Exception as e:
        msg = f"CoinGecko failed: {e}"
        logger.warning(msg)
        errors.append(msg)

    try:
        items = await fetch_newsapi_news(max_results=max_results)
        if items:
            items = _sort_by_published_desc(items)
            _news_cache["items"] = items
            _news_cache["expiresAt"] = time.time() + NEWS_CACHE_TTL_SECONDS
            return items
    except Exception as e:
        msg = f"NewsAPI failed: {e}"
        logger.warning(msg)
        errors.append(msg)

    # Final fallback: always return a valid list.
    items = get_static_news()
    items = _sort_by_published_desc(items)
    _news_cache["items"] = items
    _news_cache["expiresAt"] = time.time() + NEWS_CACHE_TTL_SECONDS
    if errors:
        logger.info("All news sources failed, using static fallback. Errors: %s", errors)
    return items


@router.get("/news", response_model=list[NewsItem])
async def get_news(
    search: Optional[str] = Query(default=None, description="Search term to match title/description"),
    category: str = Query(default="all", description="Category filter (or 'all')"),
    max_results: int = Query(default=20, ge=1, le=50, description="Max number of items returned"),
) -> list[NewsItem]:
    try:
        items = await fetch_all_news(max_results=max_results)
        items = filter_news(items, search_term=search, category=category)
        return _sort_by_published_desc(items)[:max_results]
    except Exception as e:
        logger.exception("GET /news failed, returning static fallback: %s", e)
        return get_static_news()[:max_results]

