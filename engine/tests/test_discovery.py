from kicks_engine.analytics.discovery import rank_discoveries
from kicks_engine.models import DiscoveryCriteria
from kicks_engine.providers.free_fixture import FreeFixtureProvider


def test_rank_discoveries_returns_transparent_scores():
    provider = FreeFixtureProvider()
    results = rank_discoveries(provider.snapshots(), DiscoveryCriteria(limit=5))

    assert len(results) == 5
    assert results[0].score >= results[-1].score
    assert results[0].score_breakdown.momentum >= 0
    assert results[0].rationale


def test_rank_discoveries_can_filter_sector_and_asset_type():
    provider = FreeFixtureProvider()
    results = rank_discoveries(
        provider.snapshots(),
        DiscoveryCriteria(limit=10, sectors=["Technology"], include_etfs=False),
    )

    assert results
    assert all(result.asset_type == "stock" for result in results)
    assert all(result.sector == "Technology" for result in results)

