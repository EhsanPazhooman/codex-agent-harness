"""Provision the exact accepted historical packages and run the required recovery controls."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import tempfile
import time


ROOT = Path(__file__).resolve().parents[2]
PACKAGES = {
    'legacy': ('legacy-0.1.0.tgz', '8716d588406fe71b810a27509c4edb7bb658409be9411faee176c213b4f75d0d'),
    'd': ('d-engineering-0.1.0.tgz', 'd322a7b507421667c3c41ebe0ac5f357636503afd16286ba5927923bfe059411'),
}
D_MODULES = 'c5832e5dadc5443749da7a9c9d847a165b05306064f6d6f834723a1dd07cc6a3'
LEGACY_CASE = 'previous package refuses v2 recovery with identical endpoint bytes'
OVERSIZED_CASES = (
    'oversized expanded v2 interruption after project-knowledge/global.yaml supports rollback',
    'oversized expanded v2 interruption after .harness/source-snapshot.yaml supports finish',
)
OVERSIZED_TEST = 'tests/ip20-e-r01-recovery.test.cjs'
OVERSIZED_SOURCE_LF = '3d7f6c4ad3dc27e815add6f570c6efe8555d87d1fb17eeb1009f54df18a48d8c'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify_tap(text, cases):
    reports = re.findall(r'^ok \d+ - (.+)$', text, re.MULTILINE)
    if reports != list(cases) or not re.search(r'^# skipped 0$', text, re.MULTILINE):
        raise RuntimeError(f'Required cases did not all execute and pass: {reports!r}')
    for label, expected in [('tests', len(cases)), ('pass', len(cases)), ('fail', 0), ('cancelled', 0)]:
        if not re.search(fr'^# {label} {expected}$', text, re.MULTILINE):
            raise RuntimeError(f'Unexpected TAP total for {label}')


def portable_oversized_test(scratch, out):
    source = (ROOT / OVERSIZED_TEST).read_bytes().replace(b'\r\n', b'\n')
    assert digest(source) == OVERSIZED_SOURCE_LF, 'Review the portability projection against the changed test'
    glyph = '\u754c'
    components = [glyph * width for width in (58, 58, 58, 57)]
    original = f'src/{glyph * 232}00000.txt'
    portable = '/'.join(['src', *components[:3], components[3] + '00000.txt'])
    assert len(original.encode()) == len(portable.encode()) == 709
    component_bytes = max(len(segment.encode()) for segment in portable.split('/'))
    name_max = os.pathconf(scratch, 'PC_NAME_MAX')
    assert name_max == -1 or component_bytes <= name_max
    for old, new in (
        ("      await fs.mkdir(join(canonical,'src'));",
         "      const oversizedDir = ['界'.repeat(58), '界'.repeat(58), '界'.repeat(58)];\n"
         "      await fs.mkdir(join(canonical,'src'));\n"
         "      if (large) await fs.mkdir(join(canonical,'src',...oversizedDir),{recursive:true});"),
        ("join(canonical,'src','界'.repeat(232)+String(start+i)",
         "join(canonical,'src',...oversizedDir,'界'.repeat(57)+String(start+i)"),
    ):
        assert source.count(old.encode()) == 1
        source = source.replace(old.encode(), new.encode())
    target = scratch / 'portable' / OVERSIZED_TEST
    target.parent.mkdir(parents=True)
    target.write_bytes(source)
    (target.parent.parent / 'dist').symlink_to(ROOT / 'dist', target_is_directory=True)
    (out / 'posix-fixture-layout.json').write_text(json.dumps({
        'acceptedSourceLfSha256': OVERSIZED_SOURCE_LF, 'executedSha256': digest(source),
        'relativePathUtf8Bytes': 709, 'largestComponentUtf8Bytes': component_bytes,
        'scratchNameMax': name_max, 'rows': 10_000,
    }, indent=2), encoding='utf-8')
    shutil.copyfile(target, out / 'posix-executed-test.cjs')
    return target


def main():
    if not __debug__:
        raise SystemExit('Run with Python assertions enabled')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--artifact-dir', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--offline-cache', type=Path)
    parser.add_argument('--provision-only', action='store_true', help='Check inputs and installation only. Records no recovery pass.')
    args = parser.parse_args()
    artifacts, out = args.artifact_dir.resolve(strict=True), args.out.resolve()
    assert not artifacts.is_relative_to(ROOT) and not out.is_relative_to(ROOT)
    out.mkdir(parents=True, exist_ok=True)
    assert shutil.disk_usage(out).free >= 2 * 1024**3, 'Recovery needs at least 2 GiB free scratch space'
    node = shutil.which('node')
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    assert node and npm
    version = subprocess.check_output([node, '--version'], text=True).strip()
    assert re.fullmatch(r'v24\.\d+\.\d+', version), version
    runtime = json.loads(subprocess.check_output([node, '-p',
        'JSON.stringify({platform:process.platform,arch:process.arch,'
        'node:process.version,memoryBytes:require("node:os").totalmem()})'], text=True))
    runtime['freeScratchBytes'] = shutil.disk_usage(out).free
    runtime['commit'] = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    assert runtime['commit'] == os.environ.get('GITHUB_SHA', runtime['commit'])
    (out / 'runtime.json').write_text(json.dumps(runtime, indent=2), encoding='utf-8')
    assert runtime['memoryBytes'] >= 4 * 1024**3, 'Recovery needs a runner with at least 4 GiB of RAM'
    run = runpy.run_path(str(ROOT / '.github/scripts/verify-release-package.py'))['run']
    environment = {k: v for k, v in os.environ.items()
                   if not k.upper().startswith(('NPM_CONFIG_', 'IP20_'))
                   and k.upper() not in {'NODE_OPTIONS', 'NODE_PATH', 'NODE_AUTH_TOKEN', 'NPM_TOKEN'}}
    with tempfile.TemporaryDirectory(prefix='ip20-history-', dir=out.parent) as temp:
        scratch = Path(temp).resolve()
        home, fixtures = scratch / 'home', scratch / 'fixtures'
        home.mkdir()
        fixtures.mkdir()
        user_npmrc, global_npmrc = scratch / 'user.npmrc', scratch / 'global.npmrc'
        user_npmrc.touch()
        global_npmrc.touch()
        for key in ('HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'CODEX_HOME', 'XDG_CONFIG_HOME'):
            environment[key] = str(home)
        for key in ('TMP', 'TEMP', 'TMPDIR'):
            environment[key] = str(fixtures)
        environment.update(npm_config_userconfig=str(user_npmrc), npm_config_globalconfig=str(global_npmrc),
                           npm_config_registry='https://registry.npmjs.org',
                           npm_config_cache=str(args.offline_cache.resolve(strict=True) if args.offline_cache else scratch / 'cache'),
                           npm_config_offline='true' if args.offline_cache else 'false',
                           npm_config_ignore_scripts='true', npm_config_audit='false', npm_config_fund='false')
        # Verify both inputs before invoking npm. Install only the verified copies.
        for filename, expected in PACKAGES.values():
            path = artifacts / filename
            assert path.is_file() and not path.is_symlink() and not path.is_junction(), path
            with path.open('rb') as file:
                data = file.read(4 * 1024**2 + 1)
            assert len(data) <= 4 * 1024**2 and digest(data) == expected, filename
            (scratch / filename).write_bytes(data)
        identities = {}
        for key, (filename, expected) in PACKAGES.items():
            consumer = scratch / key
            consumer.mkdir()
            (consumer / 'package.json').write_text('{"name":"ip20-history","private":true}', encoding='utf-8')
            installed_log = run([npm, 'install', '--omit=dev', scratch / filename], consumer, environment)
            (out / f'{key}-install.log').write_bytes(installed_log)
            package = consumer / 'node_modules/codexagentharness'
            cli = package / 'dist/cli.js'
            assert run([node, cli, '--version'], consumer, environment).strip() == b'0.1.0'
            modules = sorted((package / 'dist').rglob('*.js'))
            tree = digest(''.join(f'{p.relative_to(package).as_posix()} {digest(p.read_bytes())}\n' for p in modules).encode())
            if key == 'd':
                assert tree == D_MODULES, tree
            identities[key] = {'archiveSha256': expected, 'moduleTree': tree, 'cliSha256': digest(cli.read_bytes()), 'cli': str(cli)}
        (out / 'historical-identities.json').write_text(json.dumps(identities, indent=2), encoding='utf-8')
        if args.provision_only:
            print('Provisioning verified. Recovery controls were not executed.')
            return
        environment.update(IP20_LEGACY_CLI=identities['legacy']['cli'], IP20_D_CLI=identities['d']['cli'])
        for name, pattern, test, cases, seconds in (
            ('legacy', LEGACY_CASE, 'tests/ip20-d-recovery.test.cjs', (LEGACY_CASE,), 120),
            ('oversized', 'oversized expanded v2 interruption', OVERSIZED_TEST, OVERSIZED_CASES, 1400),
        ):
            if name == 'oversized':
                environment['IP20_EXPANDED_LARGE_FIXTURE'] = '1'
                if os.name == 'posix':
                    test = portable_oversized_test(scratch, out)
            command = [node, '--test', '--test-reporter=tap', '--test-concurrency=1', '--test-name-pattern', pattern, str(test)]
            log = out / f'{name}.tap'
            started = time.monotonic()
            receipt = {'command': command, 'watchdogSeconds': seconds}
            try:
                with log.open('wb') as stream:
                    result = subprocess.run(command, cwd=ROOT, env=environment, stdout=stream, stderr=subprocess.STDOUT, timeout=seconds)
                receipt['exit'] = result.returncode
            except subprocess.TimeoutExpired:
                receipt['timedOut'] = True
                raise
            finally:
                receipt['wallSeconds'] = time.monotonic() - started
                (out / f'{name}-command.json').write_text(json.dumps(receipt, indent=2), encoding='utf-8')
            result.check_returncode()
            text = log.read_text(encoding='utf-8')
            verify_tap(text, cases)
            if name == 'oversized':
                traces = [json.loads(line[2:]) for line in text.splitlines() if line.startswith('# {"plan":')]
                assert len(traces) == 2
                expected_paths = {i['cli'] for i in identities.values()}
                for trace in traces:
                    refusal_paths = {r['binary'] for r in trace['refusals']
                                     if not r.get('terminalRead') and r['status'] == 1 and not r['reply']['ok']}
                    assert refusal_paths == expected_paths
        print('All three required recovery controls passed with both historical binaries provisioned.')


if __name__ == '__main__':
    main()
