from __future__ import annotations

from collections import defaultdict

from kicks_engine.models import (
    PortfolioAnalysis,
    PortfolioHoldingAnalysis,
    PortfolioPosition,
    SectorAllocation,
    MarketSnapshot,
)


def analyze_portfolio(
    portfolio_name: str,
    positions: list[PortfolioPosition],
    snapshots: list[MarketSnapshot],
) -> PortfolioAnalysis:
    snapshots_by_symbol = {snapshot.symbol.upper(): snapshot for snapshot in snapshots}
    holdings: list[PortfolioHoldingAnalysis] = []
    risk_notes: list[str] = []

    for position in positions:
      snapshot = snapshots_by_symbol.get(position.symbol.upper())
      if snapshot is None:
          risk_notes.append(f"Missing market data for {position.symbol.upper()}.")
          continue

      market_value = position.quantity * snapshot.price
      cost_basis = position.quantity * position.average_cost
      unrealized_pnl = market_value - cost_basis
      unrealized_pnl_percent = (unrealized_pnl / cost_basis * 100) if cost_basis else 0
      holdings.append(
          PortfolioHoldingAnalysis(
              symbol=snapshot.symbol,
              name=snapshot.name,
              sector=snapshot.sector,
              quantity=position.quantity,
              average_cost=position.average_cost,
              last_price=snapshot.price,
              market_value=round(market_value, 2),
              cost_basis=round(cost_basis, 2),
              unrealized_pnl=round(unrealized_pnl, 2),
              unrealized_pnl_percent=round(unrealized_pnl_percent, 2),
              portfolio_weight=0,
          )
      )

    total_market_value = sum(holding.market_value for holding in holdings)
    total_cost_basis = sum(holding.cost_basis for holding in holdings)

    weighted_holdings: list[PortfolioHoldingAnalysis] = []
    sector_values: dict[str, float] = defaultdict(float)
    for holding in holdings:
        weight = (holding.market_value / total_market_value * 100) if total_market_value else 0
        weighted = holding.model_copy(update={"portfolio_weight": round(weight, 2)})
        weighted_holdings.append(weighted)
        sector_values[holding.sector or "Unclassified"] += holding.market_value
        if weight > 40:
            risk_notes.append(f"{holding.symbol} is {weight:.1f}% of portfolio market value.")

    sector_allocation = [
        SectorAllocation(
            sector=sector,
            market_value=round(value, 2),
            weight=round((value / total_market_value * 100) if total_market_value else 0, 2),
        )
        for sector, value in sorted(sector_values.items(), key=lambda item: item[1], reverse=True)
    ]

    if len(sector_allocation) == 1 and total_market_value:
        risk_notes.append(f"Portfolio is concentrated in {sector_allocation[0].sector}.")

    unrealized_pnl = total_market_value - total_cost_basis
    unrealized_pnl_percent = (unrealized_pnl / total_cost_basis * 100) if total_cost_basis else 0
    as_of = snapshots[0].as_of if snapshots else "unknown"

    return PortfolioAnalysis(
        portfolio_name=portfolio_name,
        as_of=as_of,
        total_market_value=round(total_market_value, 2),
        total_cost_basis=round(total_cost_basis, 2),
        unrealized_pnl=round(unrealized_pnl, 2),
        unrealized_pnl_percent=round(unrealized_pnl_percent, 2),
        holdings=weighted_holdings,
        sector_allocation=sector_allocation,
        risk_notes=risk_notes,
    )

