"""API, ingestion, error handling, and operational limit tests."""

from __future__ import annotations

import json
from fastapi.testclient import TestClient

from app.main import app
from app.parser import IngestionError, parse_filings_bytes

client = TestClient(app)


def test_health_endpoint():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["methodology_version"] == "v1.1"
    assert data["max_file_size_bytes"] == 10 * 1024 * 1024
    assert data["max_records"] == 50_000


def test_empty_input_rejected():
    resp = client.post("/api/analyze", content=b"")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "EMPTY_INPUT"


def test_malformed_json_rejected():
    resp = client.post("/api/analyze", content=b"{bad json")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_JSON"


def test_invalid_root_structure_rejected():
    resp = client.post("/api/analyze", content=b"[1, 2, 3]")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_ROOT_STRUCTURE"


def test_missing_filings_array_rejected():
    resp = client.post("/api/analyze", content=json.dumps({"company": "Test"}).encode())
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "MISSING_FILINGS_ARRAY"


def test_empty_filings_array_returns_empty_analysis():
    payload = json.dumps({"company": "Empty Corp", "filings": []}).encode()
    resp = client.post("/api/analyze", content=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "empty"
    assert data["validation_summary"]["total_records"] == 0
    assert data["selected_financials"] == []
    assert data["narrative_sections"][0]["section_id"] == "empty"


def test_file_upload_endpoint():
    payload = json.dumps({"company": "Upload Test", "filings": []}).encode()
    resp = client.post(
        "/api/analyze-file",
        files={"file": ("test.json", payload, "application/json")},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "empty"


def test_exceeded_size_limit_rejected():
    oversized = b"x" * (1024 + 1)
    try:
        parse_filings_bytes(oversized, max_file_size_bytes=1024)
        assert False, "Expected IngestionError"
    except IngestionError as exc:
        assert exc.code == "FILE_TOO_LARGE"
        assert exc.status_code == 413


def test_exceeded_record_limit_rejected():
    payload = json.dumps({"filings": [{"id": f"F{i}"} for i in range(11)]}).encode()
    try:
        parse_filings_bytes(payload, max_records=10)
        assert False, "Expected IngestionError"
    except IngestionError as exc:
        assert exc.code == "RECORD_LIMIT_EXCEEDED"
        assert exc.status_code == 413


def test_exact_10mb_boundary_and_over_limit_api():
    ten_mb = 10 * 1024 * 1024
    prefix = b'{"company": "Boundary Test", "filings": []'
    # Pad with trailing whitespace inside JSON object to hit exact 10 MB
    padding = b" " * (ten_mb - len(prefix) - 1)
    exact_payload = prefix + padding + b"}"
    assert len(exact_payload) == ten_mb

    resp_ok = client.post("/api/analyze", content=exact_payload)
    assert resp_ok.status_code == 200
    assert resp_ok.json()["status"] == "empty"

    resp_file_ok = client.post(
        "/api/analyze-file",
        files={"file": ("exact10mb.json", exact_payload, "application/json")},
    )
    assert resp_file_ok.status_code == 200

    over_payload = exact_payload + b" "
    assert len(over_payload) == ten_mb + 1

    resp_over = client.post("/api/analyze", content=over_payload)
    assert resp_over.status_code == 413
    assert resp_over.json()["error"]["code"] == "FILE_TOO_LARGE"

    resp_file_over = client.post(
        "/api/analyze-file",
        files={"file": ("over10mb.json", over_payload, "application/json")},
    )
    assert resp_file_over.status_code == 413
    assert resp_file_over.json()["error"]["code"] == "FILE_TOO_LARGE"
