from kicks_engine.analytics.portfolio import analyze_portfolio
from kicks_engine.models import PortfolioPosition
from kicks_engine.providers.free_fixture import FreeFixtureProvider


def test_analyze_portfolio_computes_exposure_and_pnl():
    provider = FreeFixtureProvider()
    analysis = analyze_portfolio(
        "long-term",
        [
            PortfolioPosition(symbol="AAPL", quantity=5, average_cost=150),
            PortfolioPosition(symbol="JPM", quantity=2, average_cost=200),
        ],
        provider.snapshots(),
    )

    assert analysis.portfolio_name == "long-term"
    assert analysis.total_market_value > analysis.total_cost_basis
    assert len(analysis.holdings) == 2
    assert analysis.sector_allocation

