from __future__ import annotations

from urllib.parse import parse_qs, urlparse

from kicks_engine.providers.alpaca import AlpacaConfig, AlpacaMarketDataProvider


def test_search_symbols_uses_alpaca_assets():
    provider = _provider(
        {
            "/v2/assets": [
                {
                    "symbol": "AAPL",
                    "name": "Apple Inc. Common Stock",
                    "exchange": "NASDAQ",
                    "class": "us_equity",
                },
                {
                    "symbol": "MSFT",
                    "name": "Microsoft Corporation Common Stock",
                    "exchange": "NASDAQ",
                    "class": "us_equity",
                },
            ]
        }
    )

    results = provider.search_symbols("apple", 5)

    assert [result.symbol for result in results] == ["AAPL"]
    assert results[0].asset_type == "stock"


def test_snapshots_maps_alpaca_snapshot_and_bars():
    provider = _provider(
        {
            "/v2/assets": [
                {
                    "symbol": "AAPL",
                    "name": "Apple Inc. Common Stock",
                    "exchange": "NASDAQ",
                    "class": "us_equity",
                }
            ],
            "/v2/stocks/snapshots": {
                "snapshots": {
                    "AAPL": {
                        "latestTrade": {"p": 110, "t": "2026-06-21T12:00:00Z"},
                        "prevDailyBar": {"c": 100},
                        "dailyBar": {"v": 12345},
                    }
                }
            },
            "/v2/stocks/bars": {
                "bars": {
                    "AAPL": [
                        {"c": 90, "h": 95, "l": 85, "v": 100},
                        {"c": 110, "h": 115, "l": 88, "v": 200},
                    ]
                }
            },
        }
    )

    snapshots = provider.snapshots(["AAPL"])

    assert len(snapshots) == 1
    assert snapshots[0].symbol == "AAPL"
    assert snapshots[0].name == "Apple Inc. Common Stock"
    assert snapshots[0].price == 110
    assert snapshots[0].previous_close == 100
    assert snapshots[0].fifty_two_week_high == 115
    assert snapshots[0].provider == "alpaca"


def test_market_overview_uses_alpaca_snapshots_for_default_groups():
    provider = _provider(
        {
            "/v2/assets": [],
            "/v2/stocks/snapshots": {
                "snapshots": {
                    "SPY": {"latestTrade": {"p": 500}, "prevDailyBar": {"c": 490}},
                    "QQQ": {"latestTrade": {"p": 450}, "prevDailyBar": {"c": 440}},
                    "XLK": {"latestTrade": {"p": 220}, "prevDailyBar": {"c": 210}},
                }
            },
            "/v2/stocks/bars": {
                "bars": {
                    "SPY": [{"c": 500, "h": 505, "l": 480}],
                    "QQQ": [{"c": 450, "h": 455, "l": 430}],
                    "XLK": [{"c": 220, "h": 225, "l": 200}],
                }
            },
        }
    )

    overview = provider.market_overview()

    assert overview.provider == "alpaca"
    assert [snapshot.symbol for snapshot in overview.major_indexes] == ["SPY", "QQQ"]
    assert [snapshot.symbol for snapshot in overview.sector_etfs] == ["XLK"]


def test_versioned_alpaca_base_url_does_not_duplicate_v2_path():
    seen_paths: list[str] = []

    def fake_http_get(url: str, headers: dict[str, str], timeout_seconds: float):
        seen_paths.append(urlparse(url).path)
        return [
            {
                "symbol": "AAPL",
                "name": "Apple Inc. Common Stock",
                "exchange": "NASDAQ",
                "class": "us_equity",
            }
        ]

    provider = AlpacaMarketDataProvider(
        AlpacaConfig(
            api_key_id="key",
            api_secret_key="secret",
            trading_base_url="https://paper-api.alpaca.markets/v2",
        ),
        http_get=fake_http_get,
    )

    assert provider.search_symbols("apple", 1)[0].symbol == "AAPL"
    assert seen_paths == ["/v2/assets"]


def _provider(payloads: dict[str, object]) -> AlpacaMarketDataProvider:
    def fake_http_get(url: str, headers: dict[str, str], timeout_seconds: float):
        parsed = urlparse(url)
        assert headers["APCA-API-KEY-ID"] == "key"
        assert headers["APCA-API-SECRET-KEY"] == "secret"
        assert timeout_seconds == 10
        if parsed.path == "/v2/stocks/snapshots":
            assert parse_qs(parsed.query)["feed"] == ["iex"]
        payload = payloads.get(parsed.path)
        if payload is None:
            raise AssertionError(f"Unexpected URL: {url}")
        return payload

    return AlpacaMarketDataProvider(
        AlpacaConfig(api_key_id="key", api_secret_key="secret"),
        http_get=fake_http_get,
    )
