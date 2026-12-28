"""Benchmark deterministic pipeline on 50,000 valid records with and without tracemalloc."""

from __future__ import annotations

import json
import platform
import time
import tracemalloc

from app.pipeline import run_analysis_pipeline


def build_payload() -> bytes:
    records = []
    for i in range(50_000):
        fy_start = 2000 + (i % 25)
        fy_str = f"{fy_start}-{(fy_start + 1) % 100:02d}"
        records.append(
            {
                "id": f"B{i:06d}",
                "form": "Accounts",
                "filed": f"{fy_start + 1}-10-15",
                "financial_year": fy_str,
                "unit": "lakhs",
                "revenue": round(100.0 + i * 0.01, 2),
                "profit": round(10.0 + (i % 500) * 0.1, 2),
            }
        )
    return json.dumps({"company": "Benchmark Corp", "filings": records}).encode("utf-8")


def main() -> None:
    raw_bytes = build_payload()
    print(f"Environment: Python {platform.python_version()} on {platform.system()} {platform.release()}")
    print(f"Payload bytes: {len(raw_bytes):,} ({len(raw_bytes) / (1024 * 1024):.2f} MB)")

    # Run 1: Without tracemalloc (wall-clock production speed)
    t0 = time.perf_counter()
    report_no_tm = run_analysis_pipeline(raw_bytes)
    elapsed_no_tm = time.perf_counter() - t0
    print(
        f"[Without tracemalloc] Total: {report_no_tm.validation_summary.total_records:,} | "
        f"Accepted: {report_no_tm.validation_summary.accepted_count:,} | "
        f"Elapsed: {elapsed_no_tm:.3f} s"
    )

    # Run 2: With tracemalloc (peak Python memory measurement)
    tracemalloc.start()
    t1 = time.perf_counter()
    report_tm = run_analysis_pipeline(raw_bytes)
    elapsed_tm = time.perf_counter() - t1
    _, peak_mem = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    print(
        f"[With tracemalloc]    Total: {report_tm.validation_summary.total_records:,} | "
        f"Accepted: {report_tm.validation_summary.accepted_count:,} | "
        f"Elapsed: {elapsed_tm:.3f} s | "
        f"Peak traced memory: {peak_mem / (1024 * 1024):.2f} MB"
    )


if __name__ == "__main__":
    main()
