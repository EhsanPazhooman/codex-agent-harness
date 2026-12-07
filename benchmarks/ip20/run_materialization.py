#!/usr/bin/env python3
"""Compare bounded workers using the reviewed IP-20-B synthetic artifacts."""
import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

from run import HERE, MIB, memory, run, save


def rss(handle, pid):
    if os.name == "nt":
        from run import ProcessMemory, process_memory
        counters = ProcessMemory()
        counters.cb = ctypes.sizeof(counters)
        if process_memory(handle, ctypes.byref(counters), counters.cb):
            return counters.rss
        return None
    try:
        return next(int(line.split()[1])*1024 for line in Path(f"/proc/{pid}/status").read_text().splitlines()
                    if line.startswith("VmRSS:"))
    except (OSError, StopIteration):
        return None


def worker(node, checkout, target, artifact, n, approach, heap, files, script=None):
    stdout = target / "stdout"
    stderr = target / "stderr"
    env = {key:value for key,value in os.environ.items()
           if key not in {"NODE_OPTIONS","NODE_PATH","NODE_V8_COVERAGE","NODE_COMPILE_CACHE","IP20_TELEMETRY"}}
    envelope = {384:768,768:1408,1024:1792}
    stop = None
    peak = parent_peak = overlap = 0
    start = time.monotonic()
    with stdout.open("wb") as out, stderr.open("wb") as err:
        args = [HERE/"materialize-worker.cjs",checkout,target,artifact,n,approach,*files] if script is None else script
        command = [node,f"--max-old-space-size={heap}",*map(str,args)]
        child = subprocess.Popen(command,cwd=target,stdin=subprocess.DEVNULL,stdout=out,stderr=err,env=env)
        try:
            while True:
                hi = memory(child) or 0
                current = rss(int(child._handle) if os.name=="nt" else None,child.pid) or 0
                parent = rss(-1,os.getpid()) or 0
                peak = max(peak,hi)
                parent_peak = max(parent_peak,parent)
                overlap = max(overlap,parent+current)
                if child.poll() is not None:
                    break
                if peak > envelope[heap]*MIB:
                    stop = "rss_watchdog"
                elif time.monotonic()-start > 85:
                    stop = "wall_timeout"
                elif stdout.stat().st_size+stderr.stat().st_size > 2*MIB:
                    stop = "output_watchdog"
                if stop:
                    child.kill()
                    break
                time.sleep(.05)
        finally:
            if child.poll() is None:
                child.kill()
            child.wait(timeout=10)
    elapsed = (time.monotonic()-start)*1000
    row = {"approach":approach,"artifact":artifact,"size":n,"images":len(files),"old_space_mib":heap,
           "rss_ceiling_bytes":envelope[heap]*MIB,"observed_child_peak_rss_bytes":peak or None,
           "observed_parent_peak_rss_bytes":parent_peak or None,"sampled_peak_parent_child_overlap_bytes":overlap or None,
           "wall_ms":elapsed,"exit_code":child.returncode,"stop":stop,"receipt_bytes":stdout.stat().st_size}
    try:
        row["worker"]=json.loads(stdout.read_text(encoding="utf-8"))
    except (OSError,ValueError):
        row["worker"]=None
    if row["worker"] is None or child.returncode:
        diagnostic = stderr.read_bytes()[:65536].decode("utf-8","replace")
        oom = "heap out of memory" in diagnostic.lower()
        resource = None
        if oom:
            resource = {"id":"experiment.worker.v8_old_space","limit":heap*MIB,"observed":None,"unit":"bytes","accuracy":"unavailable"}
        if stop=="rss_watchdog":
            resource = {"id":"experiment.worker.rss","limit":envelope[heap]*MIB,"observed":peak,"unit":"bytes","accuracy":"lower_bound"}
        if stop=="wall_timeout":
            resource = {"id":"experiment.worker.wall","limit":85000,"observed":elapsed,"unit":"milliseconds","accuracy":"lower_bound"}
        if stop=="output_watchdog":
            resource = {"id":"experiment.worker.output","limit":2*MIB,"observed":stdout.stat().st_size+stderr.stat().st_size,
                        "unit":"bytes","accuracy":"lower_bound"}
        row["refusal"]={"code":"YAML_LIMIT" if resource else "WORKER_FAILURE","resource":resource,"mutation_state":"none"}
        row["stderr_excerpt"]=diagnostic
        progress=target/"progress.json"
        if progress.exists():
            try: row["last_completed_stages"]=json.loads(progress.read_text(encoding="utf-8"))["stages"]
            except ValueError: pass
    elif row["worker"]["ok"] and script is None:
        start=time.monotonic()
        for index,image in enumerate(row["worker"]["images"],1):
            with (target/f"verified-{index}.yaml").open("rb") as stream:
                assert hashlib.file_digest(stream,"sha256").hexdigest()==image["sha256"]
        row["parent_wire_read_hash_ms"]=(time.monotonic()-start)*1000
        row["verified_transfer_bytes"]=sum(item["bytes"] for item in row["worker"]["images"])
    return row


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--checkout",type=Path,default=HERE.parent.parent)
    parser.add_argument("--smoke",action="store_true")
    parser.add_argument("--density",action="store_true")
    parser.add_argument("--density-proof",action="store_true")
    parser.add_argument("--knowledge-index",action="store_true")
    args=parser.parse_args()
    node=shutil.which("node")
    checkout=args.checkout.resolve(strict=True)
    if not node: parser.error("Node 24 executable required")
    free=int(subprocess.check_output([node,"-p","require('node:os').freemem()"]).decode())
    if free < 3*1024*MIB: parser.error("Host has less than 3 GiB free for isolated workers")
    workloads=[("inventory",10000),("snapshot",10000),("inventory",50000),("snapshot",50000),
              ("structural_graph",50000),("semantic_graph",5000),("evidence",5000),("knowledge_record",1)]
    if args.smoke: workloads=[("inventory",10000)]
    if args.density or args.density_proof: workloads=[("structural_graph",50000)]
    if args.knowledge_index: workloads=[("knowledge_index",10000)]
    result={"format":1,"free_ram_at_start":free,"poll_ms":50,"fixtures":[],"runs":[]}
    with tempfile.TemporaryDirectory(prefix="ip20b-r01-") as work:
        scratch=Path(work).resolve(strict=True)
        for artifact,n in workloads:
            project=scratch/f"{artifact}-{n}"
            project.mkdir()
            produced=run(node,checkout/"node_modules",scratch,"fixture-"+project.name,
                         [HERE/"storage-worker.cjs",checkout,project,artifact,n,"make-wire"],75)
            result["fixtures"].append(produced)
            save(args.out.resolve(),result)
            if not produced.get("stdout_json",{}).get("ok"): continue
            image=project/"ip20b-measurement.yaml"
            if args.density_proof:
                for repetition in range(1,4):
                    target=project/f"dense-emit-{repetition}"
                    target.mkdir()
                    row=worker(node,checkout,target,artifact,90000,"monolithic-emitter",768,[],
                               [HERE/"dense-wire.cjs",checkout,image,target/"whole.yaml","whole"])
                    row["repetition"]=repetition
                    result["runs"].append(row)
                    print("dense emitter",repetition,row["exit_code"],round(row["wall_ms"]/1000,2),flush=True)
                    save(args.out.resolve(),result)
                continue
            if args.density:
                denser=project/"dense.yaml"
                produced=run(node,checkout/"node_modules",scratch,"fixture-structural-90000",
                             [HERE/"dense-wire.cjs",checkout,image,denser],75)
                result["fixtures"].append(produced)
                save(args.out.resolve(),result)
                if not produced.get("stdout_json",{}).get("ok"): continue
                image=denser
                n=90000
            cases=[("A",384,False),("B",384,False)] if n<50000 else [("A",768,False),("B",384,False)]
            if args.density: cases=[("A",1024,False),("B",384,False)]
            same=None
            if artifact=="inventory" and n==50000:
                old=image.read_bytes()
                position=old.index(b'"hash": "sha256:')+len(b'"hash": "sha256:')
                replacement=(b"0" if old[position:position+1]!=b"0" else b"1")
                same=project/"new.yaml"
                same.write_bytes(old[:position]+replacement+old[position+1:])
                del old
                cases.extend([("A",384,False),("A",768,True),("B",384,True)])
            for approach,heap,pair in cases:
                for repetition in range(1,2 if args.smoke else 4):
                    target=project/f"{approach}-{heap}-{pair}-{repetition}"
                    target.mkdir()
                    row=worker(node,checkout,target,artifact,n,approach,heap,[image,same] if pair else [image])
                    row["repetition"]=repetition
                    result["runs"].append(row)
                    print(project.name,approach,heap,pair,repetition,row["exit_code"],round(row["wall_ms"]/1000,2),flush=True)
                    save(args.out.resolve(),result)


if __name__=="__main__":
    main()
