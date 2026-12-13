"""Verify the reviewed release archive and exercise its npm bin after the CI build."""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import tarfile
import tempfile


PACKAGE = 'codexagentharness'
VERSION = '0.2.0'
ENTRY = 'dist/cli.js'
SKILLS = tuple(f'.agents/skills/project-{name}/SKILL.md' for name in (
    'bootstrap', 'develop', 'requirements', 'review', 'sync'))
TEMPLATES = {'templates/AGENTS.md', *(f'templates/{path}' for path in SKILLS)}
DOCUMENTS = {'docs/semantic-contract.md', 'docs/resource-profiles.md'}
ALLOWLIST = {'dist/**/*.js', 'schemas/*.schema.yaml', *DOCUMENTS, *TEMPLATES}
FIXED_FILES = {'package.json', 'README.md', *DOCUMENTS, *TEMPLATES}
NATIVE_REFUSAL = 'NATIVE_BINDING_UNVERIFIED'

# IP-20-E-release-candidate-review.zip and its verified tarball. The inventory
# digest covers sorted "sha256  path\n" rows. Normalize only CRLF in UTF-8 members.
REVIEWED_ARCHIVE = 'c4a2c132111db1d5b1862475f84ddd263f193a15579b7e5349811a638f3777bb'
REVIEWED_RAW = '2f909439500783e886b2efd772522fbaac956fd96ffbf5956dab4975ed622095'
REVIEWED_LF = 'fdbf4595d1f1bfc15e337379f0dd0c2781234716b832b96129ae78df5479d79f'


def log(**fields):
    print(json.dumps(fields, sort_keys=True), flush=True)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def run(command, cwd, env, *, expected=0, input_bytes=None):
    argv = [str(arg) for arg in command]
    invocation = argv
    if os.name == 'nt' and argv[0].lower().endswith('.cmd'):
        # cmd.exe needs the raw quoted command tail rather than CRT quote escaping.
        assert all(not re.search(r'["%\r\n]', arg) for arg in argv), argv
        shell = subprocess.list2cmdline([os.environ['ComSpec'], '/d', '/v:off', '/s', '/c'])
        invocation = shell + ' "' + ' '.join(f'"{arg}"' for arg in argv) + '"'
    result = subprocess.run(invocation, cwd=cwd, env=env, input=input_bytes or b'',
                            capture_output=True, timeout=180, check=False)
    log(command=argv, cwd=str(cwd), exit_code=result.returncode)
    if result.returncode != expected:
        raise RuntimeError(f'Expected exit {expected}, got {result.returncode}\n'
                           + (result.stdout + result.stderr).decode('utf-8', errors='replace'))
    return result.stdout


def snapshot(root):
    entries = {}
    for path in sorted(root.rglob('*')):
        name = path.relative_to(root).as_posix()
        assert not path.is_symlink() and not path.is_junction(), name
        if path.is_dir():
            entries[name] = 'directory'
        else:
            assert path.is_file(), name
            entries[name] = sha256(path.read_bytes())
    return entries


def inspect_archive(tarball, packed):
    data = tarball.read_bytes()
    integrity = 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode('ascii')
    assert packed['integrity'] == integrity
    assert packed['shasum'] == hashlib.sha1(data).hexdigest()
    assert packed['size'] == len(data)
    files, inventory, seen = {}, {}, set()
    with tarfile.open(tarball, 'r:gz') as archive:
        for member in archive:
            assert member.type in (tarfile.REGTYPE, tarfile.AREGTYPE) and not member.linkname, member.name
            prefix, _, name = member.name.partition('/')
            assert prefix == 'package' and all(
                re.fullmatch(r'[A-Za-z0-9._-]+', part) and part not in ('.', '..')
                for part in name.split('/')), member.name
            assert name.casefold() not in seen, name
            seen.add(name.casefold())
            assert name in FIXED_FILES or re.fullmatch(
                r'dist/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.js|schemas/[A-Za-z0-9_-]+\.schema\.yaml', name), name
            assert member.mode == 0o644 or (name == ENTRY and member.mode == 0o755), (name, member.mode)
            content = archive.extractfile(member).read()
            content.decode('utf-8', errors='strict')
            files[name] = content
            inventory[name] = {'mode': member.mode, 'size': member.size, 'sha256': sha256(content),
                               'lf_sha256': sha256(content.replace(b'\r\n', b'\n'))}

    log(tarball=tarball.name, sha256=sha256(data), npm_shasum=packed['shasum'],
        npm_integrity=integrity, bytes=len(data), members=inventory)
    assert len(files) == packed['entryCount'] == len(packed['files']) == 186
    assert FIXED_FILES <= files.keys() and ENTRY in files
    assert packed['unpackedSize'] == sum(len(content) for content in files.values())
    assert {row['path']: (row['size'], row['mode']) for row in packed['files']} == {
        name: (row['size'], row['mode']) for name, row in inventory.items()}
    assert files[ENTRY].splitlines()[0] == b'#!/usr/bin/env node'

    raw_hash = sha256(''.join(f'{inventory[name]["sha256"]}  {name}\n' for name in sorted(files)).encode())
    lf_hash = sha256(''.join(f'{inventory[name]["lf_sha256"]}  {name}\n' for name in sorted(files)).encode())
    content_match = 'exact' if raw_hash == REVIEWED_RAW else 'different'
    if content_match == 'different' and lf_hash == REVIEWED_LF:
        content_match = 'CRLF/LF differences only'
    log(reviewed_archive_exact=sha256(data) == REVIEWED_ARCHIVE, reviewed_content=content_match,
        inventory_sha256=raw_hash, lf_inventory_sha256=lf_hash,
        mode_differences={name: oct(row['mode']) for name, row in inventory.items() if row['mode'] != 0o644})
    assert lf_hash == REVIEWED_LF, 'Archived paths or contents differ beyond CRLF/LF normalization'

    metadata = json.loads(files['package.json'])
    assert metadata['name'] == packed['name'] == PACKAGE
    assert metadata['version'] == packed['version'] == VERSION
    assert metadata['private'] is True and metadata['bin'] == {PACKAGE: ENTRY}
    assert metadata['engines'] == {'node': '>=24 <25'}
    assert set(metadata['files']) == ALLOWLIST and len(metadata['files']) == len(ALLOWLIST)
    return files, metadata


def smoke(shim, project, env, files):
    def cli(*args, expected=0, input_bytes=None, root=True):
        command = [shim, *args, '--json']
        if root:
            command.extend(['--root', project])
        result = json.loads(run(command, project, env, expected=expected, input_bytes=input_bytes))
        assert set(result) == {'ok', 'data', 'warnings', 'errors'}
        assert result['ok'] is (expected == 0), result
        return result['data'] if expected == 0 else result['errors']

    assert cli('--version', root=False)['text'] == VERSION
    assert run([shim, '--version'], project, env).decode().strip() == VERSION
    help_text = cli('--help', root=False)['text']
    assert 'blocked compatibility diagnostic (NATIVE_BINDING_UNVERIFIED)' in help_text
    assert run([shim, '--help'], project, env).decode().strip() == help_text.strip()

    (project / 'example.ts').write_bytes(b'export const example = 1;\n')
    initial = snapshot(project)
    config = b'{"schema_version":1,"source":{"include":["*.ts"]}}\n'
    assert cli('init', '--config-stdin', input_bytes=config)['outcome'] == 'installed'
    installed = snapshot(project)
    assert {path: installed[path] for path in initial} == initial
    assert {path for path, digest in installed.items() if digest != 'directory'} == {
        'example.ts', 'harness.yaml', 'AGENTS.md', '.gitignore', '.harness/manifest.yaml',
        '.harness/semantic-contract.md', *SKILLS}
    for dest in SKILLS:
        assert (project / dest).read_bytes() == files[f'templates/{dest}'], dest
    assert (project / '.harness/semantic-contract.md').read_bytes() == files['docs/semantic-contract.md']
    assert cli('init')['outcome'] == 'unchanged'
    assert snapshot(project) == installed

    doctor = cli('doctor', '--installation')
    assert doctor['installationState'] == 'core_installed' and doctor['semanticContractMatchesPackage']
    assert doctor['nativeVerified'] is False
    versions = doctor['versions']
    assert versions['installedRelease'] == versions['packageRelease'] == VERSION
    assert versions['manifestSchema'] == 1 and versions['compatibility']['code'] == 'RECOGNIZED_IDENTITY'
    assert cli('status')['state'] is None
    assert cli('coverage', '--project-id', 'example')['basis'] == 'current_observation'
    assert cli('update')['outcome'] == 'unchanged'
    migration = cli('migrate', '--preview')
    assert migration['availability'] == 'none_declared' and migration['datasetValidationPerformed'] is False
    assert [route['status'] for route in migration['routes']] == ['unchanged'] * 6

    before = snapshot(project)
    assert before == installed
    assert not any(path == '.codex' or path.startswith('.harness-install-') or
                   path == '.harness/sync-state.lock.yaml' or path.endswith('-staging') for path in before)
    preview = cli('init', '--native', '--preview')
    after_preview = snapshot(project)
    assert preview['execution'] == 'blocked' and preview['reviewFingerprint'] is None
    assert [issue['code'] for issue in preview['blockers']] == [NATIVE_REFUSAL]
    refusal = cli('init', '--native', '--review-fingerprint', 'sha256:' + '0' * 64,
                  '--reason', 'CI blocked diagnostic check', expected=1)
    after_execution = snapshot(project)
    log(native_preview=preview['blockers'], native_execution=refusal,
        endpoints_before=before, endpoints_after_preview=after_preview, endpoints_after_execution=after_execution)
    assert [issue['code'] for issue in refusal] == [NATIVE_REFUSAL]
    assert before == after_preview == after_execution


def main():
    if not __debug__:
        raise SystemExit('Run the release verification with Python assertions enabled')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline-cache', type=Path, help='Use a populated npm cache for local offline validation')
    args = parser.parse_args()
    repo = Path(__file__).resolve().parents[2]
    node = shutil.which('node')
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    assert node and npm, 'Node 24 and npm are required'
    env = {key: value for key, value in os.environ.items()
           if key.upper() not in {'NODE_PATH', 'NODE_OPTIONS', 'NODE_AUTH_TOKEN', 'NPM_TOKEN'}
           and not key.upper().startswith('NPM_CONFIG_')}
    with tempfile.TemporaryDirectory(prefix='harness-package-', dir=os.environ.get('RUNNER_TEMP')) as temp:
        scratch = Path(temp).resolve()
        assert not scratch.is_relative_to(repo), 'Package verification requires external scratch space'
        consumer, project, home = (scratch / name for name in ('consumer', 'project', 'home'))
        for directory in (consumer, project, home):
            directory.mkdir()
        for key in ('HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'CODEX_HOME', 'XDG_CONFIG_HOME'):
            env[key] = str(home)
        (scratch / 'user.npmrc').touch()
        (scratch / 'global.npmrc').touch()
        env.update(npm_config_userconfig=str(scratch / 'user.npmrc'),
                   npm_config_globalconfig=str(scratch / 'global.npmrc'),
                   npm_config_cache=str(args.offline_cache.resolve() if args.offline_cache else scratch / 'cache'),
                   npm_config_registry='https://registry.npmjs.org', npm_config_ignore_scripts='true',
                   npm_config_audit='false', npm_config_fund='false', npm_config_update_notifier='false',
                   npm_config_offline='true' if args.offline_cache else 'false')

        # Read the checkout identity without the disposable home used by npm and the CLI.
        checkout = run(['git', 'rev-parse', 'HEAD'], repo, os.environ).decode().strip()
        assert checkout == os.environ.get('GITHUB_SHA', checkout)
        node_version = run([node, '--version'], repo, env).decode().strip()
        assert re.fullmatch(r'v24\.\d+\.\d+', node_version), node_version
        npm_version = run([npm, '--version'], repo, env).decode().strip()
        log(checkout=checkout, platform=platform.platform(), architecture=platform.machine(),
            node=node_version, npm=npm_version, offline=args.offline_cache is not None)

        # CI has already built dist from this checkout.
        packed, = json.loads(run([npm, 'pack', '--json', '--pack-destination', scratch], repo, env))
        assert packed['filename'] == f'{PACKAGE}-{VERSION}.tgz'
        tarball = scratch / packed['filename']
        files, metadata = inspect_archive(tarball, packed)
        (consumer / 'package.json').write_text('{"name":"package-smoke","private":true}\n', encoding='utf-8')
        run([npm, 'install', '--omit=dev', tarball], consumer, env)
        dependencies = json.loads((consumer / 'package-lock.json').read_bytes())['packages']
        package_lock = dependencies[f'node_modules/{PACKAGE}']
        assert package_lock['integrity'] == packed['integrity']
        assert package_lock['resolved'] == f'file:../{tarball.name}'
        for name, version in metadata['dependencies'].items():
            assert dependencies[f'node_modules/{name}']['version'] == version
        log(installed_dependencies={name: {key: row.get(key) for key in ('version', 'resolved', 'integrity')}
                                   for name, row in dependencies.items() if name})

        installed = consumer / 'node_modules' / PACKAGE
        observed = {name: digest for name, digest in snapshot(installed).items() if digest != 'directory'}
        # POSIX npm normalizes a CRLF shebang when creating the executable link.
        if os.name != 'nt' and files[ENTRY].startswith(b'#!/usr/bin/env node\r\n'):
            files[ENTRY] = files[ENTRY].replace(b'\r\n', b'\n', 1)
        assert observed == {name: sha256(content) for name, content in files.items()}
        shim = consumer / 'node_modules/.bin' / (PACKAGE + ('.cmd' if os.name == 'nt' else ''))
        if os.name == 'nt':
            assert shim.is_file() and not shim.is_symlink()
            assert f'\\..\\{PACKAGE}\\dist\\cli.js' in shim.read_text(encoding='utf-8')
        else:
            assert shim.is_symlink() and shim.resolve() == installed / ENTRY and os.access(shim, os.X_OK)
        log(installed_bin=str(shim), installed_entry=str(installed / ENTRY), entry_sha256=observed[ENTRY])
        home_before = snapshot(home)
        smoke(shim, project, env, files)
        assert snapshot(home) == home_before
        log(package_smoke='passed')


if __name__ == '__main__':
    main()
