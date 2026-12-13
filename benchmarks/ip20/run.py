#!/usr/bin/env python3
"""Run the v0.1.0 capacity baseline with the standard library and local Node."""

import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile
import time

HERE = Path(__file__).resolve().parent
MIB = 1024 * 1024
RSS_STOP = 768 * MIB
SIZES = (40, 100, 500, 1000, 5000, 10000, 50000)
LAYOUTS = ("distributed", "dense")


if os.name == "nt":
    from ctypes import wintypes

    class ProcessMemory(ctypes.Structure):
        _fields_ = [("cb", wintypes.DWORD), ("faults", wintypes.DWORD)] + [
            (name, ctypes.c_size_t) for name in
            ("peak_rss", "rss", "peak_paged", "paged", "peak_nonpaged", "nonpaged", "pagefile", "peak_pagefile")
        ]

    process_memory = ctypes.WinDLL("psapi", use_last_error=True).GetProcessMemoryInfo
    process_memory.argtypes = [wintypes.HANDLE, ctypes.POINTER(ProcessMemory), wintypes.DWORD]
    process_memory.restype = wintypes.BOOL


def memory(child):
    if os.name == "nt":
        counters = ProcessMemory()
        counters.cb = ctypes.sizeof(counters)
        if process_memory(int(child._handle), ctypes.byref(counters), counters.cb):
            return counters.peak_rss
        return None
    if sys.platform == "darwin":
        try:
            sample = subprocess.run(
                ["/bin/ps", "-o", "rss=", "-p", str(child.pid)],
                capture_output=True, text=True, timeout=1, check=True,
            )
            # BSD ps reports current resident size in KiB.
            return int(sample.stdout.strip()) * 1024
        except (OSError, ValueError, subprocess.SubprocessError):
            return None
    try:
        status = Path(f"/proc/{child.pid}/status").read_text()
        return next(int(line.split()[1]) * 1024 for line in status.splitlines() if line.startswith("VmHWM:"))
    except (OSError, StopIteration):
        return None


def run(node, loader_path, scratch, name, args, timeout):
    telemetry = scratch / f"{name}.telemetry"
    stdout = scratch / f"{name}.stdout"
    stderr = scratch / f"{name}.stderr"
    env = os.environ.copy()
    for key in ("NODE_OPTIONS", "NODE_PATH", "NODE_V8_COVERAGE", "NODE_COMPILE_CACHE"):
        env.pop(key, None)
    env.update(NODE_PATH=str(loader_path), IP20_TELEMETRY=str(telemetry))
    command = [node, "--max-old-space-size=384", "--require", str(HERE / "telemetry.cjs"), *map(str, args)]
    started = time.monotonic()
    reason = None
    observed_peak = None
    with stdout.open("wb") as out, stderr.open("wb") as err:
        child = subprocess.Popen(command, cwd=scratch, stdin=subprocess.DEVNULL, stdout=out, stderr=err, env=env)
        try:
            while True:
                sampled = memory(child)
                if sampled is not None:
                    observed_peak = max(sampled, observed_peak or 0)
                if child.poll() is not None:
                    break
                if time.monotonic() - started > timeout:
                    reason = "wall_timeout"
                elif observed_peak is not None and observed_peak > RSS_STOP:
                    reason = "rss_watchdog"
                elif stdout.stat().st_size + stderr.stat().st_size > 20 * MIB:
                    reason = "output_watchdog"
                if reason:
                    child.kill()
                    break
                time.sleep(0.10)
        finally:
            if child.poll() is None and not reason:
                child.kill()
            child.wait(timeout=10)
    elapsed = (time.monotonic() - started) * 1000
    result = {
        "operation": name, "supervisor_elapsed_ms": elapsed, "timeout_sec": timeout,
        "exit_code": child.returncode, "supervisor_stop": reason,
        "supervisor_observed_peak_rss_bytes": observed_peak,
        "supervisor_rss_source": ("windows_peak_working_set" if os.name == "nt" else
                                  "darwin_sampled_process_rss" if sys.platform == "darwin" else
                                  "linux_proc_vm_hwm"),
        "stdout_bytes": stdout.stat().st_size, "stderr_bytes": stderr.stat().st_size
    }
    for file in (stdout, stderr):
        if file.stat().st_size <= MIB:
            data = file.read_bytes().decode("utf-8", "replace")
            for label, local in (("<scratch>", scratch), ("<benchmark-tools>", HERE)):
                data = data.replace(str(local), label)
                data = data.replace(str(local).replace("\\", "\\\\"), label)
            result[file.suffix[1:]] = data
    try:
        result["stdout_json"] = json.loads(result.get("stdout", ""))
    except ValueError:
        pass
    try:
        result["telemetry"] = json.loads(telemetry.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        result["telemetry"] = None
    print(name, round(elapsed / 1000, 2), reason or child.returncode, flush=True)
    return result


def file_hash(filename):
    with filename.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def tree_manifest(root):
    """Include every ordinary endpoint and refuse links/reparse objects before copying."""
    result = {}
    for directory, dirs, files in os.walk(root, followlinks=False, onerror=lambda e: (_ for _ in ()).throw(e)):
        for name in dirs + files:
            item = Path(directory) / name
            info = item.lstat()
            if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
                raise ValueError("Portal tree includes a link or reparse object; obtain a safe exact copy")
            key = item.relative_to(root).as_posix()
            if stat.S_ISDIR(info.st_mode):
                result[key] = ("directory",)
            elif stat.S_ISREG(info.st_mode):
                result[key] = ("file", info.st_size, file_hash(item))
            else:
                raise ValueError("Portal tree includes a non-regular endpoint")
    return result


def manifest_summary(manifest):
    canonical = json.dumps(manifest, sort_keys=True, ensure_ascii=True, separators=(",", ":")).encode()
    return {"sha256": hashlib.sha256(canonical).hexdigest(),
            "file_count": sum(row[0] == "file" for row in manifest.values()),
            "directory_count": sum(row[0] == "directory" for row in manifest.values()),
            "file_bytes": sum(row[1] for row in manifest.values() if row[0] == "file")}


def save(path, result):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(result, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")
    temporary.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", type=Path, required=True, help="Extracted or clean compiled v0.1.0 package")
    parser.add_argument("--deps", type=Path, required=True, help="Pinned Harness dependencies only")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--portal", type=Path)
    parser.add_argument("--archive", type=Path, help="Optional sibling archive identity, never executed")
    parser.add_argument("--lane", choices=("all", "portal", "matrix"), default="all")
    parser.add_argument("--size", type=int, choices=SIZES, help="Run one synthetic size")
    parser.add_argument("--layout", choices=LAYOUTS, help="Run one layout")
    parser.add_argument("--scan-only", action="store_true", help="Run fixture generation and inventory probe only")
    parser.add_argument("--inventory-timeout", type=int, choices=range(10, 361), metavar="SEC")
    parser.add_argument("--node", default="node")
    args = parser.parse_args()
    node = shutil.which(args.node)
    if not node:
        parser.error("Node 24 executable not found")
    package = args.package.resolve(strict=True)
    deps = args.deps.resolve(strict=True)
    out = args.out.resolve()
    cli = package / "dist" / "cli.js"
    worker = HERE / "worker.cjs"
    result = {"format": 1, "old_space_mib": 384, "rss_watchdog_bytes": RSS_STOP,
              "supervisor_poll_ms": 100, "telemetry_interval_ms": 500, "runs": []}
    with tempfile.TemporaryDirectory(prefix="ip20-baseline-") as temporary:
        scratch = Path(temporary).resolve(strict=True)
        result["environment"] = run(node, deps, scratch, "environment", [worker, "env", package, scratch], 10)
        save(out, result)
        if args.lane in ("all", "portal"):
            if args.portal is None:
                result["portal"] = {"status": "not_requested"}
            else:
                if args.portal.is_symlink() or getattr(args.portal.lstat(), "st_file_attributes", 0) & 0x400:
                    parser.error("Portal root may not be a link or reparse point")
                source = args.portal.resolve(strict=True)
                if (source / ".git").exists():
                    parser.error("This reproduction expects the supplied tree without Git metadata")
                original = tree_manifest(source)
                project = scratch / "portal"
                shutil.copytree(source, project, symlinks=True)
                before = tree_manifest(project)
                if original != before:
                    raise ValueError("Portal copy differs from supplied endpoints")
                row = {"source": manifest_summary(original), "before_cli": manifest_summary(before),
                       "harness_yaml_sha256": file_hash(project / "harness.yaml"),
                       "source_identity_kind": "supplied installed tree"}
                if args.archive:
                    row["sibling_archive_sha256"] = file_hash(args.archive)
                row["bootstrap_cli"] = run(node, deps, scratch, "portal-bootstrap", [
                    cli, "bootstrap", "prepare", "--root", project, "--project-id", "PortalFullApp", "--json"
                ], 90)
                after = tree_manifest(project)
                row["after_cli"] = manifest_summary(after)
                row["mutation_inventory"] = {
                    "added": len(after.keys() - before.keys()), "removed": len(before.keys() - after.keys()),
                    "content_or_kind_changed": sum(before[key] != after[key] for key in before.keys() & after.keys())
                }
                row["inventory_probe"] = run(node, deps, scratch, "portal-inventory", [worker, "scan", package, project], 90)
                result["portal"] = row
            save(out, result)
        if args.lane in ("all", "matrix"):
            for count in SIZES:
                for layout in LAYOUTS:
                    if (args.size is not None and count != args.size) or (args.layout is not None and layout != args.layout):
                        continue
                    if count < 1000 and layout != "distributed":
                        continue
                    name = f"{layout}-{count}"
                    project = scratch / name
                    row = {"layout": layout, "requested_count": count}
                    row["generator"] = run(node, deps, scratch, name + "-generate",
                                           [worker, "generate", package, project, layout, count], 120)
                    if row["generator"]["exit_code"] == 0:
                        timeout = 40 if layout == "dense" else 140
                        row["inventory_probe"] = run(node, deps, scratch, name + "-inventory",
                                                     [worker, "scan", package, project], args.inventory_timeout or timeout)
                        if not args.scan_only:
                            row["bootstrap_cli"] = run(node, deps, scratch, name + "-bootstrap", [
                                cli, "bootstrap", "prepare", "--root", project, "--project-id", "ip20-fixture", "--json"
                            ], timeout)
                    result["runs"].append(row)
                    save(out, result)
                    if project.exists():
                        if project.resolve(strict=True).parent != scratch or project.is_symlink() or (
                            getattr(project.lstat(), "st_file_attributes", 0) & 0x400
                        ):
                            raise ValueError("Fixture cleanup resolved outside the disposable directory")
                        shutil.rmtree(project)
    save(out, result)


if __name__ == "__main__":
    main()
