import pytest

from kicks_engine.providers import create_provider
from kicks_engine.providers.alpaca import AlpacaMarketDataProvider
from kicks_engine.providers.free_fixture import FreeFixtureProvider


def test_provider_factory_defaults_to_alpaca(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("KICKS_MARKET_PROVIDER", raising=False)
    monkeypatch.setenv("APCA_API_KEY_ID", "key")
    monkeypatch.setenv("APCA_API_SECRET_KEY", "secret")

    assert isinstance(create_provider(), AlpacaMarketDataProvider)


def test_provider_factory_can_select_fixture(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("KICKS_MARKET_PROVIDER", "fixture")
    assert isinstance(create_provider(), FreeFixtureProvider)


def test_provider_factory_rejects_yahoo(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("KICKS_MARKET_PROVIDER", "yahoo")

    with pytest.raises(ValueError, match="alpaca"):
        create_provider()
