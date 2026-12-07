#!/usr/bin/env python3
"""Probe exact inventory boundaries and read-only CLI entry points."""

import argparse
from pathlib import Path
import shutil
import tempfile

from run import HERE, manifest_summary, run, save, tree_manifest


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
    package = args.package.resolve(strict=True)
    deps = args.deps.resolve(strict=True)
    out = args.out.resolve()
    worker = HERE / "worker.cjs"
    cli = package / "dist" / "cli.js"
    result = {"format": 1, "boundary_runs": [], "command_runs": []}
    with tempfile.TemporaryDirectory(prefix="ip20-control-") as directory:
        scratch = Path(directory).resolve()
        for count in (905, 906):
            name = f"inventory-{count}"
            project = scratch / name
            row = {"count": count, "setup": run(node, deps, scratch, name + "-generate", [
                worker, "generate", package, project, "distributed", count
            ], 20)}
            if row["setup"]["exit_code"] == 0:
                row["inventory"] = run(node, deps, scratch, name, [worker, "scan", package, project], 30)
                row["bootstrap"] = run(node, deps, scratch, name + "-bootstrap", [
                    cli, "bootstrap", "prepare", "--root", project, "--project-id", "ip20-boundary", "--json"
                ], 30)
            result["boundary_runs"].append(row)
            save(out, result)
        project = scratch / "managed-controls"
        result["command_setup"] = run(node, deps, scratch, "managed-controls-generate", [
            worker, "generate", package, project, "distributed", 40
        ], 20)
        before = tree_manifest(project)
        for name, tokens in [
            ("init-preview", ["init", "--preview"]),
            ("installation-doctor", ["doctor", "--installation"]),
            ("native-preview", ["init", "--native", "--preview"]),
            ("update-preview", ["update", "--preview"]),
            ("migrate-preview", ["migrate", "--preview"]),
            ("incremental-prepare-uninitialized", ["sync", "prepare", "--project-id", "ip20-control"]),
            ("bootstrap-recovery-inspect", ["sync", "recover", "--mode", "bootstrap"]),
            ("incremental-recovery-inspect", ["sync", "recover", "--mode", "incremental"]),
        ]:
            row = run(node, deps, scratch, name, [cli, *tokens, "--root", project, "--json"], 20)
            result["command_runs"].append(row)
            save(out, result)
        after = tree_manifest(project)
        result["before_commands"] = manifest_summary(before)
        result["after_commands"] = manifest_summary(after)
        result["command_endpoints_unchanged"] = before == after
    save(out, result)


if __name__ == "__main__":
    main()
