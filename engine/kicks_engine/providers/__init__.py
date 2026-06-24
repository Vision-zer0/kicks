"""Market-data providers."""

from __future__ import annotations

import os

from kicks_engine.providers.base import MarketDataProvider
from kicks_engine.providers.free_fixture import FreeFixtureProvider


def create_provider() -> MarketDataProvider:
    provider = os.environ.get("KICKS_MARKET_PROVIDER", "alpaca").strip().lower()
    if provider in {"fixture", "free-fixture", "offline"}:
        return FreeFixtureProvider()
    if provider in {"alpaca", "live"}:
        from kicks_engine.providers.alpaca import AlpacaMarketDataProvider

        return AlpacaMarketDataProvider()
    raise ValueError(
        "Unsupported KICKS_MARKET_PROVIDER. Use 'alpaca' for live data or 'fixture' for offline data."
    )
