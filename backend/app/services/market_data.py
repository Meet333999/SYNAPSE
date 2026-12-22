from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from datetime import datetime, timezone
from typing import Any

import httpx
import websockets
from fastapi import WebSocket

from ..core.config import ALL_TRACKED_SYMBOLS

logger = logging.getLogger(__name__)

BINANCE_REST_MIRRORS = (
    "https://api.binance.com/api/v3",
    "https://data-api.binance.vision/api/v3",
)
BINANCE_WS_BASE = "wss://stream.binance.com:9443/stream"


async def _fetch_binance_json(
    path: str,
    params: dict[str, Any] | None = None,
    timeout: float = 10.0,
) -> Any:
    """Query Binance public REST endpoints with global market-data mirror fallback (avoids US HTTP 451)."""
    last_exc: Exception | None = None
    async with httpx.AsyncClient(timeout=timeout) as client:
        for base in BINANCE_REST_MIRRORS:
            try:
                resp = await client.get(f"{base}{path}", params=params)
                resp.raise_for_status()
                return resp.json()
            except Exception as exc:
                last_exc = exc
                logger.debug("Binance REST mirror %s%s failed: %s", base, path, exc)
    assert last_exc is not None
    raise last_exc


def normalize_symbol(symbol: str) -> str:
    clean = symbol.strip().upper()
    if not clean.endswith("USDT"):
        clean = f"{clean}USDT"
    return clean


class BinanceMarketDataService:
    """
    Maintains a single shared Binance WebSocket connection for live tickers,
    caches historical OHLCV klines with TTL, and broadcasts ticker updates
    to connected frontend WebSocket clients.
    """

    def __init__(self) -> None:
        self.tickers: dict[str, dict[str, Any]] = {}
        self._klines_cache: dict[tuple[str, str, int], tuple[float, list[dict[str, Any]]]] = {}
        self._exchange_pairs_cache: tuple[float, list[dict[str, Any]]] | None = None
        self._clients: set[WebSocket] = set()
        self._ws_task: asyncio.Task | None = None
        self._running = False

        self.connected = False
        self.last_message_at: str | None = None
        self.last_error: str | None = None
        self.reconnect_count = 0

    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        if os.getenv("VERCEL"):
            # Serverless deployment serves HTTP endpoints cleanly without a background WS daemon
            return
        # Warm initial ticker snapshot via REST once so local/container clients have immediate prices
        asyncio.create_task(self._warm_tickers_snapshot())
        self._ws_task = asyncio.create_task(self._ws_loop())

    async def stop(self) -> None:
        self._running = False
        if self._ws_task and not self._ws_task.done():
            self._ws_task.cancel()
            try:
                await self._ws_task
            except asyncio.CancelledError:
                pass
        self.connected = False

    async def _warm_tickers_snapshot(self) -> None:
        try:
            rows = await _fetch_binance_json("/ticker/24hr", timeout=8.0)
            tracked = set(ALL_TRACKED_SYMBOLS)
            for row in rows:
                sym = row.get("symbol", "")
                if sym in tracked:
                    self.tickers[sym] = {
                        "symbol": sym,
                        "ticker": sym.replace("USDT", ""),
                        "price": float(row.get("lastPrice", 0.0)),
                        "changePct": float(row.get("priceChangePercent", 0.0)),
                        "high": float(row.get("highPrice", 0.0)),
                        "low": float(row.get("lowPrice", 0.0)),
                        "open": float(row.get("openPrice", 0.0)),
                        "volume": float(row.get("volume", 0.0)),
                        "quoteVolume": float(row.get("quoteVolume", 0.0)),
                        "updatedAt": datetime.now(timezone.utc).isoformat(),
                    }
        except Exception as exc:
            logger.warning("Initial ticker warmup failed: %s", exc)

    async def _ws_loop(self) -> None:
        streams = "/".join(f"{s.lower()}@ticker" for s in ALL_TRACKED_SYMBOLS)
        ws_url = f"{BINANCE_WS_BASE}?streams={streams}"
        backoff = 1.0

        while self._running:
            try:
                async with websockets.connect(
                    ws_url,
                    ping_interval=20,
                    ping_timeout=20,
                    close_timeout=5,
                ) as ws:
                    self.connected = True
                    self.last_error = None
                    backoff = 1.0
                    logger.info("Connected to Binance combined ticker stream (%d pairs)", len(ALL_TRACKED_SYMBOLS))

                    async for raw in ws:
                        if not self._running:
                            break
                        payload = json.loads(raw)
                        d = payload.get("data", payload)
                        sym = d.get("s")
                        if not sym:
                            continue
                        now_iso = datetime.now(timezone.utc).isoformat()
                        item = {
                            "symbol": sym,
                            "ticker": sym.replace("USDT", ""),
                            "price": float(d["c"]),
                            "changePct": float(d["P"]),
                            "high": float(d["h"]),
                            "low": float(d["l"]),
                            "open": float(d["o"]),
                            "volume": float(d["v"]),
                            "quoteVolume": float(d["q"]),
                            "updatedAt": now_iso,
                        }
                        self.tickers[sym] = item
                        self.last_message_at = now_iso
                        await self._broadcast({"type": "ticker", "data": item})
            except asyncio.CancelledError:
                break
            except Exception as exc:
                self.connected = False
                self.last_error = str(exc)
                self.reconnect_count += 1
                logger.warning("Binance WebSocket disconnected (%s). Falling back to REST warmup & reconnecting in %.1fs...", exc, backoff)
                await self._warm_tickers_snapshot()
                if self.tickers:
                    await self._broadcast({"type": "snapshot", "connected": False, "data": list(self.tickers.values())})
                await self._broadcast({"type": "status", "connected": False, "error": self.last_error})
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2.0, 30.0)

    async def register_client(self, ws: WebSocket) -> None:
        await ws.accept()
        self._clients.add(ws)
        # Immediately push snapshot so client renders without waiting
        await ws.send_json({
            "type": "snapshot",
            "connected": self.connected,
            "data": list(self.tickers.values()),
        })

    def unregister_client(self, ws: WebSocket) -> None:
        self._clients.discard(ws)

    async def _broadcast(self, message: dict[str, Any]) -> None:
        if not self._clients:
            return
        dead: list[WebSocket] = []
        for client in list(self._clients):
            try:
                await client.send_json(message)
            except Exception:
                dead.append(client)
        for client in dead:
            self._clients.discard(client)

    def get_status(self) -> dict[str, Any]:
        return {
            "connected": self.connected,
            "trackedSymbols": len(ALL_TRACKED_SYMBOLS),
            "cachedTickers": len(self.tickers),
            "connectedClients": len(self._clients),
            "lastMessageAt": self.last_message_at,
            "reconnectCount": self.reconnect_count,
            "lastError": self.last_error,
        }

    async def get_ticker(self, symbol: str) -> dict[str, Any]:
        clean = normalize_symbol(symbol)
        if clean in self.tickers:
            return self.tickers[clean]

        row = await _fetch_binance_json("/ticker/24hr", params={"symbol": clean}, timeout=8.0)
        item = {
            "symbol": clean,
            "ticker": clean.replace("USDT", ""),
            "price": float(row["lastPrice"]),
            "changePct": float(row["priceChangePercent"]),
            "high": float(row["highPrice"]),
            "low": float(row["lowPrice"]),
            "open": float(row["openPrice"]),
            "volume": float(row["volume"]),
            "quoteVolume": float(row["quoteVolume"]),
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        self.tickers[clean] = item
        return item

    async def get_klines(
        self,
        symbol: str,
        interval: str = "1h",
        limit: int = 168,
        cache_ttl_seconds: int = 120,
    ) -> list[dict[str, Any]]:
        clean = normalize_symbol(symbol)
        cache_key = (clean, interval, limit)
        now = time.time()
        cached = self._klines_cache.get(cache_key)
        if cached and cached[0] > now:
            return cached[1]

        try:
            rows = await _fetch_binance_json(
                "/klines",
                params={"symbol": clean, "interval": interval, "limit": limit},
                timeout=12.0,
            )
        except Exception:
            # Return stale cache if Binance REST temporarily fails
            if cached:
                return cached[1]
            raise

        candles: list[dict[str, Any]] = []
        for idx, r in enumerate(rows):
            open_ms = int(r[0])
            candles.append({
                "index": idx,
                "timestamp": datetime.fromtimestamp(open_ms / 1000.0, tz=timezone.utc).isoformat(),
                "openTimeMs": open_ms,
                "open": float(r[1]),
                "high": float(r[2]),
                "low": float(r[3]),
                "close": float(r[4]),
                "volume": float(r[5]),
                "quoteVolume": float(r[7]),
            })

        self._klines_cache[cache_key] = (now + cache_ttl_seconds, candles)
        return candles

    async def get_supported_usdt_pairs(self) -> list[dict[str, Any]]:
        now = time.time()
        if self._exchange_pairs_cache and self._exchange_pairs_cache[0] > now:
            return self._exchange_pairs_cache[1]

        rows = await _fetch_binance_json("/ticker/24hr", timeout=10.0)

        pairs = [
            {
                "symbol": r["symbol"],
                "ticker": r["symbol"].replace("USDT", ""),
                "price": float(r["lastPrice"]),
                "changePct": float(r["priceChangePercent"]),
                "high": float(r["highPrice"]),
                "low": float(r["lowPrice"]),
                "volume": float(r["volume"]),
                "quoteVolume": float(r["quoteVolume"]),
            }
            for r in rows
            if r.get("symbol", "").endswith("USDT")
            and not any(x in r["symbol"] for x in ("UPUSDT", "DOWNUSDT", "BULLUSDT", "BEARUSDT"))
            and float(r.get("lastPrice", 0)) > 0
        ]
        pairs.sort(key=lambda x: x["quoteVolume"], reverse=True)
        self._exchange_pairs_cache = (now + 60.0, pairs)
        return pairs
