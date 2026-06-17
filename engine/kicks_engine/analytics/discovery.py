from __future__ import annotations

import math

from kicks_engine.models import DiscoveryCriteria, DiscoveryResult, MarketSnapshot, ScoreBreakdown


def rank_discoveries(snapshots: list[MarketSnapshot], criteria: DiscoveryCriteria) -> list[DiscoveryResult]:
    filtered = _filter_snapshots(snapshots, criteria)
    if not filtered:
        return []

    volumes = [snapshot.volume for snapshot in filtered]
    volume_low = min(volumes)
    volume_high = max(volumes)

    results = [
        _score_snapshot(snapshot, criteria, volume_low, volume_high)
        for snapshot in filtered
    ]
    results.sort(key=lambda result: result.score, reverse=True)
    return results[: criteria.limit]


def _filter_snapshots(snapshots: list[MarketSnapshot], criteria: DiscoveryCriteria) -> list[MarketSnapshot]:
    allowed_symbols = {symbol.upper() for symbol in criteria.symbols or []}
    allowed_sectors = {sector.lower() for sector in criteria.sectors or []}
    query = criteria.query.lower() if criteria.query else None

    filtered: list[MarketSnapshot] = []
    for snapshot in snapshots:
        if allowed_symbols and snapshot.symbol.upper() not in allowed_symbols:
            continue
        if allowed_sectors and (snapshot.sector or "").lower() not in allowed_sectors:
            continue
        if not criteria.include_etfs and snapshot.asset_type == "etf":
            continue
        if criteria.min_price is not None and snapshot.price < criteria.min_price:
            continue
        if criteria.max_price is not None and snapshot.price > criteria.max_price:
            continue
        if query and query not in snapshot.symbol.lower() and query not in snapshot.name.lower():
            continue
        filtered.append(snapshot)

    return filtered


def _score_snapshot(
    snapshot: MarketSnapshot,
    criteria: DiscoveryCriteria,
    volume_low: float,
    volume_high: float,
) -> DiscoveryResult:
    momentum = _clamp(50 + snapshot.momentum_30d * 4, 0, 100)
    volatility = _clamp(100 - snapshot.volatility_30d * 2.5, 0, 100)
    liquidity = _normalize(snapshot.volume, volume_low, volume_high)
    valuation = _valuation_score(snapshot.pe_ratio)
    portfolio_fit = _portfolio_fit(snapshot, criteria)
    score = (
        momentum * 0.35
        + volatility * 0.20
        + liquidity * 0.20
        + valuation * 0.15
        + portfolio_fit * 0.10
    )
    breakdown = ScoreBreakdown(
        momentum=round(momentum, 1),
        volatility=round(volatility, 1),
        liquidity=round(liquidity, 1),
        valuation=round(valuation, 1),
        portfolio_fit=round(portfolio_fit, 1),
    )

    return DiscoveryResult(
        symbol=snapshot.symbol,
        name=snapshot.name,
        asset_type=snapshot.asset_type,
        sector=snapshot.sector,
        price=snapshot.price,
        score=round(_clamp(score, 0, 100), 1),
        score_breakdown=breakdown,
        rationale=_rationale(snapshot, breakdown),
        snapshot=snapshot,
    )


def _valuation_score(pe_ratio: float | None) -> float:
    if pe_ratio is None or math.isnan(pe_ratio):
        return 55
    if pe_ratio <= 15:
        return 90
    if pe_ratio <= 25:
        return 75
    if pe_ratio <= 40:
        return 55
    return 35


def _portfolio_fit(snapshot: MarketSnapshot, criteria: DiscoveryCriteria) -> float:
    held = {symbol.upper() for symbol in criteria.portfolio_symbols or []}
    if snapshot.symbol.upper() in held:
        return 35
    if snapshot.asset_type == "etf":
        return 70
    return 60


def _rationale(snapshot: MarketSnapshot, breakdown: ScoreBreakdown) -> list[str]:
    reasons = [
        f"30d momentum {snapshot.momentum_30d:.1f}%",
        f"liquidity score {breakdown.liquidity:.1f}",
        f"volatility score {breakdown.volatility:.1f}",
    ]
    if snapshot.pe_ratio is not None:
        reasons.append(f"P/E {snapshot.pe_ratio:.1f}")
    else:
        reasons.append("valuation unavailable")
    return reasons


def _normalize(value: float, low: float, high: float) -> float:
    if high == low:
        return 75
    return _clamp(((value - low) / (high - low)) * 100, 0, 100)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))

