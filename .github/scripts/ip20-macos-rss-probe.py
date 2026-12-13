import json,platform,shutil,sys,tempfile
from pathlib import Path
assert sys.platform=='darwin' and platform.machine()=='arm64'
root=Path.cwd()
sys.path.insert(0,str(root/'benchmarks/ip20'))
from run import run
node=shutil.which('node')
assert node
with tempfile.TemporaryDirectory(prefix='ip20-darwin-rss-') as name:
  child=run(node,root/'node_modules',Path(name),'native-rss',
            ['-e','const bytes = Buffer.alloc(8 * 1024 * 1024, 1); setTimeout(() => console.log(JSON.stringify({bytes: bytes.length})), 1200)'],10)
  assert child['exit_code']==0 and child['supervisor_stop'] is None
  assert child['supervisor_rss_source']=='darwin_sampled_process_rss'
  assert child['supervisor_observed_peak_rss_bytes']>0
  print(json.dumps(child,indent=2))
