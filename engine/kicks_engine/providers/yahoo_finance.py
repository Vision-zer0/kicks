from __future__ import annotations

import math
import os
from datetime import datetime, timezone
from typing import Any

import yfinance as yf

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


class YahooFinanceProvider(MarketDataProvider):
    name = "yahoo"

    def __init__(self) -> None:
        self._fixture = FreeFixtureProvider()
        self._fixture_symbols = {symbol.symbol.upper(): symbol for symbol in self._fixture.symbols()}

    def symbols(self) -> list[SymbolSearchResult]:
        return self._fixture.symbols()

    def search_symbols(self, query: str, limit: int) -> list[SymbolSearchResult]:
        search = yf.Search(query, max_results=limit)
        results: list[SymbolSearchResult] = []
        for quote in search.quotes:
            asset_type = _asset_type(quote.get("quoteType") or quote.get("typeDisp"))
            if asset_type is None:
                continue
            symbol = str(quote.get("symbol") or "").strip().upper()
            name = str(quote.get("longname") or quote.get("shortname") or symbol).strip()
            exchange = str(quote.get("exchDisp") or quote.get("exchange") or "UNKNOWN").strip()
            if not symbol or not name:
                continue
            results.append(
                SymbolSearchResult(
                    symbol=symbol,
                    name=name,
                    asset_type=asset_type,
                    exchange=exchange,
                    sector=quote.get("sector") or quote.get("sectorDisp"),
                    currency=str(quote.get("currency") or "USD"),
                )
            )
        return results[:limit]

    def snapshots(self, symbols: list[str] | None = None) -> list[MarketSnapshot]:
        resolved_symbols = _normalize_symbols(symbols or _default_symbols(self._fixture.symbols()))
        snapshots: list[MarketSnapshot] = []
        for symbol in resolved_symbols:
            snapshot = self._snapshot(symbol)
            if snapshot is not None:
                snapshots.append(snapshot)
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

    def _snapshot(self, symbol: str) -> MarketSnapshot | None:
        ticker = yf.Ticker(symbol)
        history = ticker.history(period="6mo", interval="1d", auto_adjust=False)
        if history is None or history.empty or "Close" not in history:
            return None

        closes = history["Close"].dropna()
        if closes.empty:
            return None

        fast = ticker.fast_info
        fixture = self._fixture_symbols.get(symbol.upper())
        info = _safe_info(ticker) if fixture is None or os.environ.get("KICKS_YAHOO_LOAD_INFO") == "1" else {}
        last_close = _finite(closes.iloc[-1])
        if last_close is None:
            return None

        price = _first_number(
            _fast_get(fast, "lastPrice"),
            info.get("regularMarketPrice"),
            last_close,
        )
        previous_close = _first_number(
            _fast_get(fast, "regularMarketPreviousClose"),
            _fast_get(fast, "previousClose"),
            info.get("regularMarketPreviousClose"),
            _finite(closes.iloc[-2]) if len(closes) > 1 else price,
        )
        if price is None or previous_close is None or previous_close <= 0:
            return None

        market_cap = _first_number(_fast_get(fast, "marketCap"), info.get("marketCap"))
        volume = _first_number(
            _fast_get(fast, "lastVolume"),
            info.get("regularMarketVolume"),
            _history_volume(history),
            0,
        )
        pe_ratio = _first_number(info.get("trailingPE"), info.get("forwardPE"))
        year_high = _first_number(_fast_get(fast, "yearHigh"), info.get("fiftyTwoWeekHigh"), max(closes))
        year_low = _first_number(_fast_get(fast, "yearLow"), info.get("fiftyTwoWeekLow"), min(closes))
        name = str(
            info.get("longName")
            or info.get("shortName")
            or (fixture.name if fixture else symbol.upper())
        )
        sector = info.get("sector") or (fixture.sector if fixture else None)

        return MarketSnapshot(
            symbol=symbol.upper(),
            name=name,
            asset_type=_asset_type(info.get("quoteType")) or (fixture.asset_type if fixture else "stock"),
            sector=str(sector) if sector else None,
            price=round(price, 4),
            previous_close=round(previous_close, 4),
            market_cap=market_cap,
            volume=volume or 0,
            pe_ratio=pe_ratio,
            fifty_two_week_high=round(year_high or price, 4),
            fifty_two_week_low=round(year_low or price, 4),
            momentum_30d=round(_momentum(closes), 4),
            volatility_30d=round(_volatility(closes), 4),
            provider=self.name,
            as_of=_history_as_of(history),
        )


def _default_symbols(fixture_symbols: list[SymbolSearchResult]) -> list[str]:
    configured = os.environ.get("KICKS_LIVE_SYMBOLS")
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


def _asset_type(value: Any) -> str | None:
    normalized = str(value or "").lower()
    if normalized in {"equity", "stock"}:
        return "stock"
    if normalized == "etf":
        return "etf"
    return None


def _safe_info(ticker: yf.Ticker) -> dict[str, Any]:
    try:
        info = ticker.info
        return info if isinstance(info, dict) else {}
    except Exception:
        return {}


def _fast_get(fast: Any, key: str) -> Any:
    try:
        return fast.get(key)
    except Exception:
        return None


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


def _history_volume(history: Any) -> float | None:
    if "Volume" not in history:
        return None
    values = history["Volume"].dropna()
    if values.empty:
        return None
    return _finite(values.iloc[-1])


def _momentum(closes: Any) -> float:
    if len(closes) < 2:
        return 0
    prior_index = max(0, len(closes) - 22)
    prior = _finite(closes.iloc[prior_index])
    latest = _finite(closes.iloc[-1])
    if prior is None or latest is None or prior <= 0:
        return 0
    return ((latest - prior) / prior) * 100


def _volatility(closes: Any) -> float:
    returns = closes.pct_change().dropna().tail(30)
    if returns.empty:
        return 0
    value = _finite(returns.std())
    if value is None:
        return 0
    return value * math.sqrt(252) * 100


def _history_as_of(history: Any) -> str:
    if history is None or history.empty:
        return _now_iso()
    index_value = history.index[-1]
    try:
        dt = index_value.to_pydatetime()
    except AttributeError:
        return _now_iso()
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
