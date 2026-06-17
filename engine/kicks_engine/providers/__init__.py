"""Market-data providers."""

from __future__ import annotations

import os

from kicks_engine.providers.base import MarketDataProvider
from kicks_engine.providers.free_fixture import FreeFixtureProvider


def create_provider() -> MarketDataProvider:
    provider = os.environ.get("KICKS_MARKET_PROVIDER", "yahoo").strip().lower()
    if provider in {"fixture", "free-fixture", "offline"}:
        return FreeFixtureProvider()
    if provider in {"yahoo", "yfinance", "live"}:
        from kicks_engine.providers.yahoo_finance import YahooFinanceProvider

        return YahooFinanceProvider()
    raise ValueError(
        "Unsupported KICKS_MARKET_PROVIDER. Use 'yahoo' for live data or 'fixture' for offline data."
    )
