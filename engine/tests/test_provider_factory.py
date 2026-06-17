import pytest

from kicks_engine.providers import create_provider
from kicks_engine.providers.free_fixture import FreeFixtureProvider
from kicks_engine.providers.yahoo_finance import YahooFinanceProvider


def test_provider_factory_defaults_to_yahoo(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("KICKS_MARKET_PROVIDER", raising=False)
    assert isinstance(create_provider(), YahooFinanceProvider)


def test_provider_factory_can_select_fixture(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("KICKS_MARKET_PROVIDER", "fixture")
    assert isinstance(create_provider(), FreeFixtureProvider)
