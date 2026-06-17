from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


def to_camel(value: str) -> str:
    parts = value.split("_")
    return parts[0] + "".join(part.capitalize() for part in parts[1:])


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="forbid",
    )


AssetType = Literal["stock", "etf"]


class SymbolSearchRequest(CamelModel):
    query: str = Field(min_length=1)
    limit: int = Field(default=10, gt=0, le=50)


class SymbolSearchResult(CamelModel):
    symbol: str
    name: str
    asset_type: AssetType
    exchange: str
    sector: str | None
    currency: str = "USD"


class MarketSnapshot(CamelModel):
    symbol: str
    name: str
    asset_type: AssetType
    sector: str | None
    price: float = Field(gt=0)
    previous_close: float = Field(gt=0)
    market_cap: float | None
    volume: float = Field(ge=0)
    pe_ratio: float | None
    fifty_two_week_high: float = Field(gt=0)
    fifty_two_week_low: float = Field(gt=0)
    momentum_30d: float
    volatility_30d: float = Field(ge=0)
    provider: str
    as_of: str


class MarketOverviewResponse(CamelModel):
    as_of: str
    provider: str
    major_indexes: list[MarketSnapshot]
    sector_etfs: list[MarketSnapshot]


class DiscoveryCriteria(CamelModel):
    query: str | None = None
    limit: int = Field(default=10, gt=0, le=100)
    min_price: float | None = Field(default=None, gt=0)
    max_price: float | None = Field(default=None, gt=0)
    sectors: list[str] | None = None
    symbols: list[str] | None = None
    include_etfs: bool = True
    portfolio_symbols: list[str] | None = None


class ScoreBreakdown(CamelModel):
    momentum: float = Field(ge=0, le=100)
    volatility: float = Field(ge=0, le=100)
    liquidity: float = Field(ge=0, le=100)
    valuation: float = Field(ge=0, le=100)
    portfolio_fit: float = Field(ge=0, le=100)


class DiscoveryResult(CamelModel):
    symbol: str
    name: str
    asset_type: AssetType
    sector: str | None
    price: float
    score: float = Field(ge=0, le=100)
    score_breakdown: ScoreBreakdown
    rationale: list[str]
    snapshot: MarketSnapshot


class PortfolioPosition(CamelModel):
    symbol: str
    quantity: float = Field(gt=0)
    average_cost: float = Field(ge=0)


class PortfolioAnalyzeRequest(CamelModel):
    portfolio_name: str = Field(min_length=1)
    positions: list[PortfolioPosition] = Field(min_length=1)


class PortfolioHoldingAnalysis(CamelModel):
    symbol: str
    name: str
    sector: str | None
    quantity: float
    average_cost: float
    last_price: float
    market_value: float
    cost_basis: float
    unrealized_pnl: float
    unrealized_pnl_percent: float
    portfolio_weight: float


class SectorAllocation(CamelModel):
    sector: str
    market_value: float
    weight: float


class PortfolioAnalysis(CamelModel):
    portfolio_name: str
    as_of: str
    total_market_value: float
    total_cost_basis: float
    unrealized_pnl: float
    unrealized_pnl_percent: float
    holdings: list[PortfolioHoldingAnalysis]
    sector_allocation: list[SectorAllocation]
    risk_notes: list[str]


class DataRefreshResponse(CamelModel):
    provider: str
    as_of: str
    snapshots: list[MarketSnapshot]

