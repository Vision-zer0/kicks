from __future__ import annotations

import json
from importlib.resources import files

from kicks_engine.models import (
    DataRefreshResponse,
    MarketOverviewResponse,
    MarketSnapshot,
    SymbolSearchResult,
)
from kicks_engine.providers.base import MarketDataProvider


class FreeFixtureProvider(MarketDataProvider):
    name = "free-fixture"

    def symbols(self) -> list[SymbolSearchResult]:
        return [
            SymbolSearchResult.model_validate(row)
            for row in _load_json("us_symbols.json")
        ]

    def search_symbols(self, query: str, limit: int) -> list[SymbolSearchResult]:
        normalized = query.strip().lower()
        matches = [
            symbol
            for symbol in self.symbols()
            if normalized in symbol.symbol.lower() or normalized in symbol.name.lower()
        ]
        return matches[:limit]

    def snapshots(self, symbols: list[str] | None = None) -> list[MarketSnapshot]:
        snapshots = [
            MarketSnapshot.model_validate(row)
            for row in _load_json("market_snapshots.json")
        ]
        if not symbols:
            return snapshots

        allowed = {symbol.upper() for symbol in symbols}
        return [snapshot for snapshot in snapshots if snapshot.symbol.upper() in allowed]

    def market_overview(self) -> MarketOverviewResponse:
        snapshots = self.snapshots()
        by_symbol = {snapshot.symbol: snapshot for snapshot in snapshots}
        major_indexes = [by_symbol[symbol] for symbol in ["SPY", "QQQ", "VTI", "IWM"] if symbol in by_symbol]
        sector_etfs = [by_symbol[symbol] for symbol in ["XLK", "XLF", "XLE"] if symbol in by_symbol]
        as_of = snapshots[0].as_of if snapshots else "unknown"

        return MarketOverviewResponse(
            as_of=as_of,
            provider=self.name,
            major_indexes=major_indexes,
            sector_etfs=sector_etfs,
        )

    def refresh(self) -> DataRefreshResponse:
        snapshots = self.snapshots()
        return DataRefreshResponse(
            provider=self.name,
            as_of=snapshots[0].as_of if snapshots else "unknown",
            snapshots=snapshots,
        )


def _load_json(filename: str) -> list[dict]:
    resource = files("kicks_engine.data").joinpath(filename)
    return json.loads(resource.read_text(encoding="utf8"))

