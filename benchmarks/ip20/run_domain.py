#!/usr/bin/env python3
"""Run independent, deterministic Knowledge and graph workloads."""

import argparse
from pathlib import Path
import shutil
import tempfile

from run import HERE, run, save


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", type=Path, required=True)
    parser.add_argument("--deps", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--node", default="node")
    args = parser.parse_args()
    node = shutil.which(args.node)
    if not node:
        parser.error("Node 24 executable not found")
    result = {"format": 1, "domain_runs": []}
    with tempfile.TemporaryDirectory(prefix="ip20-domain-") as directory:
        scratch = Path(directory).resolve()
        package = args.package.resolve(strict=True)
        deps = args.deps.resolve(strict=True)
        for groups in (1, 25, 100, 199, 200, 501):
            name = f"groups-{groups}"
            result["domain_runs"].append(run(node, deps, scratch, name, [
                HERE / "domain.cjs", package, scratch / name, groups
            ], 60))
            save(args.out.resolve(), result)


if __name__ == "__main__":
    main()
