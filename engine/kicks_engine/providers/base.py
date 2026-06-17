from __future__ import annotations

from abc import ABC, abstractmethod

from kicks_engine.models import (
    DataRefreshResponse,
    MarketOverviewResponse,
    MarketSnapshot,
    SymbolSearchResult,
)


class MarketDataProvider(ABC):
    name: str

    @abstractmethod
    def symbols(self) -> list[SymbolSearchResult]:
        raise NotImplementedError

    @abstractmethod
    def search_symbols(self, query: str, limit: int) -> list[SymbolSearchResult]:
        raise NotImplementedError

    @abstractmethod
    def snapshots(self, symbols: list[str] | None = None) -> list[MarketSnapshot]:
        raise NotImplementedError

    @abstractmethod
    def market_overview(self) -> MarketOverviewResponse:
        raise NotImplementedError

    @abstractmethod
    def refresh(self) -> DataRefreshResponse:
        raise NotImplementedError

