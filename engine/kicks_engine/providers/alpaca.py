from __future__ import annotations

import json
import math
import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from kicks_engine.models import (
    DataRefreshResponse,
    MarketOverviewResponse,
    MarketSnapshot,
    SymbolSearchResult,
)
from kicks_engine.providers.base import MarketDataProvider
from kicks_engine.providers.free_fixture import FreeFixtureProvider


DEFAULT_MAJOR_MARKET_SYMBOLS = ["SPY", "QQQ", "VTI", "IWM"]
DEFAULT_SECTOR_ETFS = ["XLK", "XLF", "XLE", "XLY", "XLP", "XLV", "XLI", "XLU", "XLB", "XLRE", "XLC"]
HttpGet = Callable[[str, dict[str, str], float], dict[str, Any]]


@dataclass(frozen=True)
class AlpacaConfig:
    api_key_id: str
    api_secret_key: str
    trading_base_url: str = "https://paper-api.alpaca.markets"
    data_base_url: str = "https://data.alpaca.markets"
    data_feed: str = "iex"
    timeout_seconds: float = 10

    @classmethod
    def from_env(cls) -> "AlpacaConfig":
        env = _merged_env()
        api_key_id = env.get("KICKS_ALPACA_API_KEY_ID") or env.get("APCA_API_KEY_ID")
        api_secret_key = env.get("KICKS_ALPACA_SECRET_KEY") or env.get("APCA_API_SECRET_KEY")
        if not api_key_id or not api_secret_key:
            raise ValueError("Alpaca credentials are required: set APCA_API_KEY_ID and APCA_API_SECRET_KEY.")

        return cls(
            api_key_id=api_key_id,
            api_secret_key=api_secret_key,
            trading_base_url=env.get("KICKS_ALPACA_TRADING_BASE_URL")
            or env.get("APCA_API_BASE_URL")
            or cls.trading_base_url,
            data_base_url=env.get("KICKS_ALPACA_DATA_BASE_URL") or cls.data_base_url,
            data_feed=env.get("KICKS_ALPACA_DATA_FEED") or env.get("ALPACA_DATA_FEED") or cls.data_feed,
            timeout_seconds=_float_env(env.get("KICKS_HTTP_TIMEOUT_SECONDS"), cls.timeout_seconds),
        )


class AlpacaMarketDataProvider(MarketDataProvider):
    name = "alpaca"

    def __init__(
        self,
        config: AlpacaConfig | None = None,
        http_get: HttpGet | None = None,
    ) -> None:
        self.config = config or AlpacaConfig.from_env()
        self._http_get = http_get or _http_get
        self._fixture = FreeFixtureProvider()
        self._fixture_symbols = {symbol.symbol.upper(): symbol for symbol in self._fixture.symbols()}
        self._assets_cache: list[dict[str, Any]] | None = None

    def symbols(self) -> list[SymbolSearchResult]:
        return [_asset_to_search_result(asset) for asset in self._assets()]

    def search_symbols(self, query: str, limit: int) -> list[SymbolSearchResult]:
        normalized = query.strip().upper()
        scored = [
            (asset, _score_asset(asset, normalized))
            for asset in self._assets()
        ]
        matches = [
            asset
            for asset, score in sorted(scored, key=lambda item: (-item[1], _asset_symbol(item[0])))
            if score > 0
        ]
        return [_asset_to_search_result(asset) for asset in matches[:limit]]

    def snapshots(self, symbols: list[str] | None = None) -> list[MarketSnapshot]:
        resolved_symbols = _normalize_symbols(symbols or _default_symbols(self._fixture.symbols()))
        if not resolved_symbols:
            return []

        snapshots_payload = self._stock_snapshots(resolved_symbols)
        bars_payload = self._stock_bars(resolved_symbols)
        asset_lookup = self._asset_lookup_optional()

        snapshots: list[MarketSnapshot] = []
        for symbol in resolved_symbols:
            snapshot = snapshots_payload.get(symbol)
            if not snapshot:
                continue
            parsed = self._snapshot(symbol, snapshot, bars_payload.get(symbol, []), asset_lookup.get(symbol))
            if parsed is not None:
                snapshots.append(parsed)
        return snapshots

    def market_overview(self) -> MarketOverviewResponse:
        major_indexes = self.snapshots(DEFAULT_MAJOR_MARKET_SYMBOLS)
        sector_etfs = self.snapshots(DEFAULT_SECTOR_ETFS)
        snapshots = major_indexes + sector_etfs
        return MarketOverviewResponse(
            as_of=snapshots[0].as_of if snapshots else _now_iso(),
            provider=self.name,
            major_indexes=major_indexes,
            sector_etfs=sector_etfs,
        )

    def refresh(self) -> DataRefreshResponse:
        snapshots = self.snapshots()
        return DataRefreshResponse(
            provider=self.name,
            as_of=snapshots[0].as_of if snapshots else _now_iso(),
            snapshots=snapshots,
        )

    def _snapshot(
        self,
        symbol: str,
        snapshot: dict[str, Any],
        bars: list[dict[str, Any]],
        asset: dict[str, Any] | None,
    ) -> MarketSnapshot | None:
        price = _latest_price(snapshot)
        previous_close = _first_number(
            _nested(snapshot, "prevDailyBar", "c"),
            _nested(snapshot, "dailyBar", "o"),
        )
        if price is None or previous_close is None or previous_close <= 0:
            return None

        fixture = self._fixture_symbols.get(symbol.upper())
        closes = [_finite(bar.get("c")) for bar in bars]
        closes = [value for value in closes if value is not None]
        highs = [_finite(bar.get("h")) for bar in bars]
        highs = [value for value in highs if value is not None]
        lows = [_finite(bar.get("l")) for bar in bars]
        lows = [value for value in lows if value is not None]

        return MarketSnapshot(
            symbol=symbol.upper(),
            name=_asset_name(asset) or (fixture.name if fixture else symbol.upper()),
            asset_type=_asset_type(asset) or (fixture.asset_type if fixture else "stock"),
            sector=fixture.sector if fixture else None,
            price=round(price, 4),
            previous_close=round(previous_close, 4),
            market_cap=None,
            volume=_first_number(
                _nested(snapshot, "dailyBar", "v"),
                _nested(snapshot, "minuteBar", "v"),
                bars[-1].get("v") if bars else None,
                0,
            )
            or 0,
            pe_ratio=None,
            fifty_two_week_high=round(max(highs or [price]), 4),
            fifty_two_week_low=round(min(lows or [price]), 4),
            momentum_30d=round(_momentum(closes), 4),
            volatility_30d=round(_volatility(closes), 4),
            provider=self.name,
            as_of=_snapshot_as_of(snapshot),
        )

    def _assets(self) -> list[dict[str, Any]]:
        if self._assets_cache is None:
            response = self._request_json(
                self.config.trading_base_url,
                "/v2/assets",
                {
                    "status": "active",
                    "asset_class": "us_equity",
                },
            )
            if not isinstance(response, list):
                raise ValueError("Unexpected Alpaca assets response.")
            self._assets_cache = [asset for asset in response if isinstance(asset, dict)]
        return self._assets_cache

    def _asset_lookup_optional(self) -> dict[str, dict[str, Any]]:
        try:
            return {_asset_symbol(asset): asset for asset in self._assets()}
        except Exception:
            return {}

    def _stock_snapshots(self, symbols: list[str]) -> dict[str, dict[str, Any]]:
        response = self._request_json(
            self.config.data_base_url,
            "/v2/stocks/snapshots",
            {
                "symbols": ",".join(symbols),
                "feed": self.config.data_feed,
            },
        )
        snapshots = response.get("snapshots", response) if isinstance(response, dict) else {}
        return {
            symbol.upper(): snapshot
            for symbol, snapshot in snapshots.items()
            if isinstance(symbol, str) and isinstance(snapshot, dict)
        }

    def _stock_bars(self, symbols: list[str]) -> dict[str, list[dict[str, Any]]]:
        start = (datetime.now(timezone.utc) - timedelta(days=190)).date().isoformat()
        response = self._request_json(
            self.config.data_base_url,
            "/v2/stocks/bars",
            {
                "symbols": ",".join(symbols),
                "timeframe": "1Day",
                "start": start,
                "feed": self.config.data_feed,
                "adjustment": "raw",
                "limit": "10000",
            },
        )
        bars = response.get("bars", {}) if isinstance(response, dict) else {}
        return {
            symbol.upper(): [bar for bar in values if isinstance(bar, dict)]
            for symbol, values in bars.items()
            if isinstance(symbol, str) and isinstance(values, list)
        }

    def _request_json(self, base_url: str, path: str, params: dict[str, str]) -> dict[str, Any] | list[dict[str, Any]]:
        return self._http_get(
            _url(base_url, path, params),
            {
                "APCA-API-KEY-ID": self.config.api_key_id,
                "APCA-API-SECRET-KEY": self.config.api_secret_key,
            },
            self.config.timeout_seconds,
        )


def _default_symbols(fixture_symbols: list[SymbolSearchResult]) -> list[str]:
    configured = _merged_env().get("KICKS_LIVE_SYMBOLS")
    if configured:
        return _normalize_symbols(configured.split(","))
    return [symbol.symbol for symbol in fixture_symbols]


def _normalize_symbols(symbols: list[str]) -> list[str]:
    seen: set[str] = set()
    normalized: list[str] = []
    for symbol in symbols:
        value = symbol.strip().upper()
        if value and value not in seen:
            normalized.append(value)
            seen.add(value)
    return normalized


def _http_get(url: str, headers: dict[str, str], timeout_seconds: float) -> dict[str, Any] | list[dict[str, Any]]:
    request = Request(url, headers={"User-Agent": "kicks-engine/0.1", **headers})
    try:
        with urlopen(request, timeout=timeout_seconds) as response:
            return json.loads(response.read().decode("utf8"))
    except HTTPError as exc:
        body = exc.read().decode("utf8", errors="replace")
        raise RuntimeError(f"Alpaca request failed with HTTP {exc.code}: {body[:300]}") from exc


def _url(base_url: str, path: str, params: dict[str, str]) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/v2") and path.startswith("/v2/"):
        base = base[:-3]
    if base.endswith("/v1beta1") and path.startswith("/v1beta1/"):
        base = base[:-8]
    return f"{base}{path}?{urlencode(params)}"


def _asset_to_search_result(asset: dict[str, Any]) -> SymbolSearchResult:
    symbol = _asset_symbol(asset)
    return SymbolSearchResult(
        symbol=symbol,
        name=_asset_name(asset) or symbol,
        asset_type=_asset_type(asset) or "stock",
        exchange=str(asset.get("exchange") or "UNKNOWN"),
        sector=None,
        currency="USD",
    )


def _score_asset(asset: dict[str, Any], query: str) -> int:
    symbol = _asset_symbol(asset)
    name = (_asset_name(asset) or "").upper()
    if symbol == query:
        return 1000
    if symbol.startswith(query):
        return 800
    if name.startswith(query):
        return 600
    if query in symbol:
        return 400
    if query in name:
        return 200
    return 0


def _asset_symbol(asset: dict[str, Any]) -> str:
    return str(asset.get("symbol") or "").strip().upper()


def _asset_name(asset: dict[str, Any] | None) -> str | None:
    if not asset:
        return None
    value = str(asset.get("name") or "").strip()
    return value or None


def _asset_type(asset: dict[str, Any] | None) -> str | None:
    if not asset:
        return None
    name = (_asset_name(asset) or "").lower()
    attributes = " ".join(str(value).lower() for value in asset.get("attributes") or [])
    if "etf" in name or "fund" in name or "exchange traded" in attributes:
        return "etf"
    return "stock"


def _latest_price(snapshot: dict[str, Any]) -> float | None:
    return _first_number(
        _nested(snapshot, "latestTrade", "p"),
        _nested(snapshot, "dailyBar", "c"),
        _nested(snapshot, "minuteBar", "c"),
        _midpoint(_nested(snapshot, "latestQuote", "bp"), _nested(snapshot, "latestQuote", "ap")),
    )


def _nested(payload: dict[str, Any], parent: str, key: str) -> Any:
    value = payload.get(parent)
    return value.get(key) if isinstance(value, dict) else None


def _first_number(*values: Any) -> float | None:
    for value in values:
        parsed = _finite(value)
        if parsed is not None:
            return parsed
    return None


def _finite(value: Any) -> float | None:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(parsed):
        return None
    return parsed


def _midpoint(left: Any, right: Any) -> float | None:
    left_value = _finite(left)
    right_value = _finite(right)
    if left_value is None or right_value is None:
        return None
    return (left_value + right_value) / 2


def _momentum(closes: list[float]) -> float:
    if len(closes) < 2:
        return 0
    prior_index = max(0, len(closes) - 22)
    prior = closes[prior_index]
    latest = closes[-1]
    if prior <= 0:
        return 0
    return ((latest - prior) / prior) * 100


def _volatility(closes: list[float]) -> float:
    if len(closes) < 2:
        return 0
    returns = [
        (current - previous) / previous
        for previous, current in zip(closes, closes[1:])
        if previous > 0
    ][-30:]
    if not returns:
        return 0
    average = sum(returns) / len(returns)
    variance = sum((value - average) ** 2 for value in returns) / len(returns)
    return math.sqrt(variance) * math.sqrt(252) * 100


def _snapshot_as_of(snapshot: dict[str, Any]) -> str:
    for parent in ("latestTrade", "latestQuote", "dailyBar", "minuteBar"):
        value = _nested(snapshot, parent, "t")
        if value:
            return str(value)
    return _now_iso()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _merged_env() -> dict[str, str]:
    return {**_dotenv_values(), **os.environ}


def _dotenv_values() -> dict[str, str]:
    for path in _dotenv_candidates():
        if path.exists():
            return _parse_dotenv(path)
    return {}


def _dotenv_candidates() -> list[Path]:
    candidates = [Path.cwd() / ".env"]
    candidates.extend(parent / ".env" for parent in Path.cwd().parents)
    return candidates


def _parse_dotenv(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw_line in path.read_text(encoding="utf8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip("\"'")
    return values


def _float_env(value: str | None, default: float) -> float:
    if not value:
        return default
    try:
        parsed = float(value)
    except ValueError:
        return default
    return parsed if parsed > 0 else default
