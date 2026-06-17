from __future__ import annotations

import json
import sys
from typing import Any

import pydantic
from pydantic import ValidationError

from kicks_engine.analytics.discovery import rank_discoveries
from kicks_engine.analytics.portfolio import analyze_portfolio
from kicks_engine.models import (
    DiscoveryCriteria,
    PortfolioAnalyzeRequest,
    SymbolSearchRequest,
)
from kicks_engine.providers.free_fixture import FreeFixtureProvider


def main() -> int:
    try:
        raw = sys.stdin.read()
        request = json.loads(raw)
        action = request.get("action")
        payload = request.get("payload") or {}
        data = handle(action, payload)
        print(json.dumps({"ok": True, "data": data}, separators=(",", ":")))
        return 0
    except Exception as exc:
        error_type = exc.__class__.__name__
        message = str(exc)
        print(json.dumps({"ok": False, "error": {"type": error_type, "message": message}}, separators=(",", ":")))
        return 1


def handle(action: str, payload: dict[str, Any]) -> Any:
    provider = FreeFixtureProvider()

    if action == "symbol_search":
        request = SymbolSearchRequest.model_validate(payload)
        return [result.model_dump(by_alias=True) for result in provider.search_symbols(request.query, request.limit)]

    if action == "market_overview":
        return provider.market_overview().model_dump(by_alias=True)

    if action == "discover":
        criteria = DiscoveryCriteria.model_validate(payload)
        results = rank_discoveries(provider.snapshots(), criteria)
        return [result.model_dump(by_alias=True) for result in results]

    if action == "portfolio_analyze":
        request = PortfolioAnalyzeRequest.model_validate(payload)
        analysis = analyze_portfolio(request.portfolio_name, request.positions, provider.snapshots())
        return analysis.model_dump(by_alias=True)

    if action == "data_refresh":
        return provider.refresh().model_dump(by_alias=True)

    if action == "doctor":
        return {
            "status": "ok",
            "pythonVersion": sys.version.split()[0],
            "pydanticVersion": pydantic.__version__,
            "provider": provider.name,
            "universe": "US stocks + ETFs",
            "symbols": len(provider.symbols()),
        }

    raise ValueError(f"Unsupported engine action: {action}")


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except ValidationError as exc:
        print(json.dumps({"ok": False, "error": {"type": "ValidationError", "message": str(exc)}}, separators=(",", ":")))
        raise SystemExit(1)

