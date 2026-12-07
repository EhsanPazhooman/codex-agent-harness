"""Run the IP-20-C laboratory pipeline under the accepted benchmark supervisor."""

import argparse
from pathlib import Path
import shutil
import stat
import tempfile

from run import HERE, file_hash, manifest_summary, run, save, tree_manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--portal", type=Path)
    parser.add_argument("--matrix", action="store_true")
    parser.add_argument("--size", type=int, choices=(1000, 5000, 10000, 50000))
    parser.add_argument("--layout", choices=("distributed", "dense"))
    parser.add_argument("--knowledge", action="store_true")
    parser.add_argument("--byte-heavy", action="store_true")
    parser.add_argument("--heavy", action="store_true")
    parser.add_argument("--controls", action="store_true")
    parser.add_argument("--node", default="node")
    args = parser.parse_args()
    node = shutil.which(args.node)
    if not node:
        parser.error("Node 24 executable not found")
    deps = HERE.parents[1] / "node_modules"
    result = {"format": 1, "runs": []}
    with tempfile.TemporaryDirectory(prefix="ip20-c-integrated-") as directory:
        scratch = Path(directory).resolve()

        def measure(name, project, *inputs, timeout=360):
            row = run(node, deps, scratch, name, [HERE / "c-integrated.cjs", project, *inputs], timeout)
            result["runs"].append(row)
            save(args.out.resolve(), result)
            return row

        if args.portal:
            source_stat = args.portal.lstat()
            if stat.S_ISLNK(source_stat.st_mode) or getattr(source_stat, "st_file_attributes", 0) & 0x400:
                parser.error("Portal root may not be a link or reparse point")
            source = args.portal.resolve(strict=True)
            original = tree_manifest(source)
            project = scratch / "portal"
            shutil.copytree(source, project, symlinks=True)
            before = tree_manifest(project)
            if original != before:
                raise ValueError("Portal copy differs from supplied endpoints")
            row = measure("PortalFullApp", project, "portal", timeout=90)
            after = tree_manifest(project)
            row.update(harness_yaml_sha256=file_hash(source / "harness.yaml"),
                       before=manifest_summary(before), after=manifest_summary(after),
                       mutation_inventory={
                           "added": sorted(after.keys() - before.keys()),
                           "removed": sorted(before.keys() - after.keys()),
                           "content_or_kind_changed": sorted(key for key in before.keys() & after.keys()
                                                            if before[key] != after[key]),
                       })
            save(args.out.resolve(), result)
        if args.matrix:
            for count in ((args.size,) if args.size else (1000, 5000, 10000, 50000)):
                for layout in ((args.layout,) if args.layout else ("distributed", "dense")):
                    name = f"{layout}-{count}"
                    measure(name, scratch / name, layout, count, timeout=750 if count == 50000 else 360)
        if args.knowledge:
            measure("knowledge-heavy", scratch / "knowledge", "knowledge", 1000, timeout=90)
        if args.heavy:
            for layout, count in (("heavy", 1000), ("import-heavy", 1500)):
                name = f"{layout}-{count}"
                measure(name, scratch / name, layout, count)
            measure("heavy-ast-one-over", scratch / "heavy-ast-limit", "heavy", 1000,
                    "analysis.ast_nodes", 250, timeout=90)
        if args.byte_heavy:
            measure("byte-heavy-3000", scratch / "byte-heavy", "heavy", 3000)
            measure("source-bytes-one-over", scratch / "byte-limit", "heavy", 3000,
                    "analysis.source_bytes", "fixture-bytes-minus-one")
        if args.controls:
            for resource, limit in (("analysis.files", 399), ("graph.nodes", 1),
                                    ("analysis.occurrences", 1), ("graph.merged_edges", 1)):
                name = resource.replace(".", "-")
                measure(name, scratch / name, "distributed", 1000, resource, limit, timeout=90)


if __name__ == "__main__":
    main()
