#!/usr/bin/env python3
"""Explore artifact codecs without running Bootstrap or changing project scope."""

import argparse
from pathlib import Path
import shutil
import tempfile

from run import HERE, run, save


WORKLOAD = {
    "inventory": (1000, 5000, 10000, 50000),
    "snapshot": (1000, 5000, 10000, 50000),
    "knowledge_record": (1,),
    "knowledge_collection": (1000, 5000, 10000),
    "knowledge_index": (1000, 10000),
    "semantic_graph": (1000, 5000, 10000),
    "structural_graph": (1000, 10000, 50000),
    "evidence": (1000, 5000, 10000),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--checkout", type=Path, default=HERE.parent.parent)
    parser.add_argument("--node", default="node")
    parser.add_argument("--only", choices=(*WORKLOAD, "malformed"))
    parser.add_argument("--reader-controls", action="store_true",
                        help="Generate 50k raw YAML separately and exercise the real parser gate in a fresh process")
    parser.add_argument("--repeats", type=int, choices=(1, 3), default=3)
    args = parser.parse_args()
    node = shutil.which(args.node)
    if not node:
        parser.error("Node 24 executable not found")
    checkout = args.checkout.resolve(strict=True)
    if not (checkout / "dist" / "resources" / "policy.js").is_file():
        parser.error("Build the IP-20-B checkout first")
    out = args.out.resolve()
    result = {"format": 1, "repeats": args.repeats, "max_old_space_mib": 384, "requested_cases": [],
              "supervisor_rss_bytes": 768 * 1024 * 1024, "runs": []}
    cases = [(artifact, size, "roundtrip") for artifact, sizes in WORKLOAD.items() for size in sizes]
    cases.append(("inventory", 1000, "malformed"))
    if args.only:
        cases = [case for case in cases if case[0] == args.only and case[2] == "roundtrip"] if args.only != "malformed" else [cases[-1]]
    if args.reader_controls:
        cases = [(artifact, 50000, "read-wire") for artifact in ("inventory", "snapshot", "structural_graph")]
    result["requested_cases"] = cases
    with tempfile.TemporaryDirectory(prefix="ip20b-storage-") as directory:
        scratch = Path(directory).resolve(strict=True)
        for artifact, size, mode in cases:
            for repetition in range(1, args.repeats + 1):
                name = f"{artifact}-{size}-{mode}-{repetition}"
                target = scratch / name
                target.mkdir()
                setup = None
                if mode == "read-wire":
                    setup = run(node, checkout / "node_modules", scratch, name + "-setup", [
                        HERE / "storage-worker.cjs", checkout, target, artifact, size, "make-wire"
                    ], 75)
                    if not setup.get("stdout_json", {}).get("ok"):
                        result["runs"].append({"artifact": artifact, "size": size, "mode":mode,
                                               "repetition": repetition, "setup": setup, "reader_started": False})
                        save(out, result)
                        continue
                row = run(node, checkout / "node_modules", scratch, name, [
                    HERE / "storage-worker.cjs", checkout, target, artifact, size, mode
                ], 75)
                result["runs"].append({"artifact": artifact, "size": size, "mode":mode, "repetition": repetition,
                                       **({"setup": setup, "reader_started": True} if setup else {}), **row})
                save(out, result)


if __name__ == "__main__":
    main()
