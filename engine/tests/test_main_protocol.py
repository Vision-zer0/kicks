import json
import os
import subprocess
import sys
from pathlib import Path


ENGINE = Path(__file__).resolve().parents[1] / "kicks_engine" / "main.py"


def test_engine_protocol_symbol_search():
    result = subprocess.run(
        [sys.executable, str(ENGINE)],
        input=json.dumps({"action": "symbol_search", "payload": {"query": "apple", "limit": 5}}),
        text=True,
        capture_output=True,
        env={**os.environ, "KICKS_MARKET_PROVIDER": "fixture"},
        check=True,
    )

    envelope = json.loads(result.stdout)
    assert envelope["ok"] is True
    assert envelope["data"][0]["symbol"] == "AAPL"


def test_engine_protocol_validation_error():
    result = subprocess.run(
        [sys.executable, str(ENGINE)],
        input=json.dumps({"action": "symbol_search", "payload": {"query": "", "limit": 5}}),
        text=True,
        capture_output=True,
        env={**os.environ, "KICKS_MARKET_PROVIDER": "fixture"},
    )

    envelope = json.loads(result.stdout)
    assert result.returncode == 1
    assert envelope["ok"] is False
