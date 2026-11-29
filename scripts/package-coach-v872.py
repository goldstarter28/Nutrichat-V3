#!/usr/bin/env python3
"""Build the reviewed V8.7.2 patch, its hash manifest and transactional installer.

This script reads the working-tree diff; it never commits, stages or pushes.
Run it only after the final code and release documentation are ready.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import subprocess
import sys
from datetime import datetime, timezone
import zipfile

BASE = '05e4a12abd79d5f6458bb9ac79fc530b71aa2516'
VERSION = '8.7.2'
FOLDER = 'NutriTrace_Coach_V8_7_2'

INSTALLER = r'''#!/usr/bin/env python3
"""Install only the reviewed patch files after complete integrity preflight."""
from __future__ import annotations
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tempfile

PACKAGE = Path(__file__).resolve().parent
BASE = '05e4a12abd79d5f6458bb9ac79fc530b71aa2516'
VERSION = '8.7.2'

class InstallError(Exception):
    pass

def sha(data):
    return hashlib.sha256(data).hexdigest()

def command(args, cwd, *, env=None):
    result = subprocess.run(args, cwd=cwd, env=env, capture_output=True)
    if result.returncode:
        raise InstallError('Comando non riuscito: ' + ' '.join(args[:3]) + '\n' +
                           result.stderr.decode('utf-8', errors='replace').strip())
    return result.stdout

def repository(value=None):
    start = Path(value or Path.cwd()).resolve()
    try:
        root = Path(command(['git', 'rev-parse', '--show-toplevel'], start).decode().strip()).resolve()
        git_dir = Path(command(['git', 'rev-parse', '--absolute-git-dir'], root).decode().strip()).resolve()
    except (OSError, InstallError) as e:
        raise InstallError('Esegui dalla cartella del repository Nutrichat-V3 oppure usa --repo PERCORSO.') from e
    if not (root / 'app.js').is_file() or not (root / 'index.html').is_file():
        raise InstallError('Il percorso non contiene il progetto NutriTrace atteso.')
    return root, git_dir

def safe_path(root, name):
    if not isinstance(name, str) or not name or '\\' in name or '\x00' in name:
        raise InstallError('Percorso non valido nel manifest.')
    relative = PurePosixPath(name)
    if relative.is_absolute() or any(p in ('', '.', '..') for p in relative.parts):
        raise InstallError('Percorso non sicuro nel manifest: ' + name)
    if any(p == '.git' or p == 'node_modules' or p.startswith('.env') for p in relative.parts):
        raise InstallError('Il pacchetto non può modificare dati privati o configurazioni: ' + name)
    path = root.joinpath(*relative.parts)
    current = root
    for part in relative.parts:
        current = current / part
        if current.is_symlink():
            raise InstallError('Collegamento simbolico non consentito: ' + name)
    return path

def file_hash(path):
    if path.is_symlink():
        raise InstallError('Collegamento simbolico non consentito: ' + str(path))
    if not path.exists():
        return None
    if not path.is_file():
        raise InstallError('Era atteso un file regolare: ' + str(path))
    return sha(path.read_bytes())

def load_manifest():
    try:
        manifest = json.loads((PACKAGE / 'manifest.json').read_text('utf-8'))
    except (OSError, ValueError) as e:
        raise InstallError('Manifest assente o danneggiato.') from e
    if manifest.get('schema') != 1 or manifest.get('version') != VERSION or manifest.get('base_commit') != BASE:
        raise InstallError('Formato o versione del pacchetto non supportati.')
    rows = manifest.get('files')
    if not isinstance(rows, list) or not rows or len(rows) > 1000:
        raise InstallError('Elenco file del manifest non valido.')
    seen = set()
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get('path'), str) or row['path'] in seen:
            raise InstallError('Voci duplicate o non valide nel manifest.')
        safe_path(PACKAGE / 'payload', row.get('path'))
        seen.add(row['path'])
        for key in ('before_sha256', 'after_sha256'):
            value = row.get(key)
            if value is not None and (not isinstance(value, str) or not re.fullmatch('[0-9a-f]{64}', value)):
                raise InstallError('Hash non valido per ' + row['path'])
        if row['before_sha256'] == row['after_sha256']:
            raise InstallError('Voce senza modifica: ' + row['path'])
        if not isinstance(row.get('mode'), int) or row['mode'] not in (0o644, 0o755):
            raise InstallError('Permessi non supportati per ' + row['path'])
    return manifest

def preflight(root, manifest):
    changes, problems = [], []
    # Complete payload validation happens before local compatibility checks and any write.
    expected_payload = {r['path'] for r in manifest['files'] if r['after_sha256'] is not None}
    actual_payload = {p.relative_to(PACKAGE / 'payload').as_posix() for p in (PACKAGE / 'payload').rglob('*') if p.is_file() or p.is_symlink()}
    if actual_payload != expected_payload:
        problems.append('Elenco file del payload diverso dal manifest.')
    for row in manifest['files']:
        payload = safe_path(PACKAGE / 'payload', row['path'])
        actual = file_hash(payload)
        if actual != row['after_sha256']:
            problems.append('Payload corrotto o incompleto: ' + row['path'])
    for row in manifest['files']:
        local = safe_path(root, row['path'])
        actual = file_hash(local)
        if actual not in (row['before_sha256'], row['after_sha256']):
            problems.append('Versione locale sconosciuta o modificata: ' + row['path'])
        elif actual != row['after_sha256']:
            changes.append(row)
        # Preserve an independently staged edit, even if the working file was restored.
        staged = subprocess.run(['git', 'show', ':' + row['path']], cwd=root, capture_output=True)
        if staged.returncode == 0 and sha(staged.stdout) not in (row['before_sha256'], row['after_sha256']):
            problems.append('Modifica già nello staging da preservare: ' + row['path'])
    if problems:
        raise InstallError('\n'.join(problems) + '\nNessun file è stato modificato. Usa la V8.7.1 compatibile oppure conserva e rivedi prima le modifiche locali.')
    return changes

def atomic_write(path, data, mode):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix='.nutritrace-write-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(name, mode)
        os.replace(name, path)
    finally:
        try:
            os.unlink(name)
        except FileNotFoundError:
            pass

def verify_installed(root, manifest):
    changed = [r['path'] for r in manifest['files']
               if file_hash(safe_path(root, r['path'])) != r['after_sha256']]
    if changed:
        raise InstallError('I file sono cambiati durante la verifica: ' + ', '.join(changed))

def runtime_check(root):
    if not shutil.which('node') or not shutil.which('git'):
        raise InstallError('Servono Node.js e Git nel PATH. Nessun file è stato modificato.')
    output = command(['node', '--version'], root).decode().strip()
    try:
        major = int(output.lstrip('v').split('.')[0])
    except ValueError as e:
        raise InstallError('Versione Node.js non riconosciuta.') from e
    if major < 22:
        raise InstallError('Usa Node.js 22 o successivo prima di installare. Versione rilevata: ' + output)

def run_tests(root, manifest):
    runtime_check(root)
    syntax = [r['path'] for r in manifest['files'] if r['after_sha256'] is not None
              and Path(r['path']).suffix in ('.js', '.cjs', '.mjs')]
    print('Verifica sintassi JavaScript: ' + str(len(syntax)) + ' file.', flush=True)
    for name in syntax:
        command(['node', '--check', name], root)
    tests = sorted(p.relative_to(root).as_posix() for p in (root / 'tests').glob('*.test.js'))
    if not tests:
        raise InstallError('Suite di regressione assente.')
    print('Suite completa Node: ' + str(len(tests)) + ' file di test.', flush=True)
    result = subprocess.run(['node', '--test', *tests], cwd=root)
    if result.returncode:
        raise InstallError('Suite di regressione fallita (exit ' + str(result.returncode) + ').')

def git_index_path(root):
    raw = command(['git', 'rev-parse', '--git-path', 'index'], root).decode().strip()
    path = Path(raw)
    return path if path.is_absolute() else root / path

def stage_atomically(root, names):
    # Stage against a private index, then publish it with the ordinary Git index lock.
    # This leaves the real index unchanged if git add fails.
    index = git_index_path(root)
    lock = index.with_name(index.name + '.lock')
    fd = None
    temporary = None
    try:
        fd = os.open(lock, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        original = index.read_bytes() if index.exists() else None
        tmp_fd, temporary = tempfile.mkstemp(prefix='nutritrace-index-', dir=index.parent)
        os.close(tmp_fd)
        if original is not None:
            Path(temporary).write_bytes(original)
        else:
            os.unlink(temporary)
        env = dict(os.environ, GIT_INDEX_FILE=str(temporary))
        command(['git', 'add', '--', *names], root, env=env)
        now = index.read_bytes() if index.exists() else None
        if now != original:
            raise InstallError('Lo staging è cambiato durante il controllo. Nessuna modifica allo staging applicata.')
        os.replace(temporary, index)
        temporary = None
    except FileExistsError as e:
        raise InstallError('Git è occupato (index.lock presente). Nessuno staging applicato.') from e
    finally:
        if temporary is not None:
            try:
                Path(temporary).unlink()
            except FileNotFoundError:
                pass
            try:
                Path(temporary + '.lock').unlink()
            except FileNotFoundError:
                pass
        if fd is not None:
            os.close(fd)
            lock.unlink(missing_ok=True)

def install(root, git_dir, manifest, changes, stage):
    runtime_check(root)
    backup = None
    originals = {}
    written = []
    created_dirs = []
    if changes:
        base_dir = git_dir / 'nutritrace-backups'
        base_dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        backup = Path(tempfile.mkdtemp(prefix='v8.7.2-' + stamp + '-', dir=base_dir))
        for row in changes:
            path = safe_path(root, row['path'])
            content = path.read_bytes() if path.exists() else None
            mode = path.stat().st_mode & 0o777 if path.exists() else row['mode']
            originals[row['path']] = (content, mode)
            if content is not None:
                target = backup / 'files' / row['path']
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)
                target.chmod(mode)
        (backup / 'backup.json').write_text(json.dumps({
            'version': VERSION, 'repo': str(root), 'base_commit': BASE,
            'files': [{'path': name, 'existed': data is not None,
                       'sha256': sha(data) if data is not None else None, 'mode': mode}
                      for name, (data, mode) in originals.items()]
        }, indent=2) + '\n', 'utf-8')
    try:
        # Recheck immediately before mutation; tests or a user may have changed a file after preflight.
        for row in changes:
            path = safe_path(root, row['path'])
            original = originals[row['path']][0]
            if file_hash(path) != (sha(original) if original is not None else None):
                raise InstallError('File modificato durante la preparazione: ' + row['path'])
        for row in changes:
            path = safe_path(root, row['path'])
            parent = path.parent
            missing = []
            while parent != root and not parent.exists():
                missing.append(parent)
                parent = parent.parent
            created_dirs.extend(reversed(missing))
            written.append(row)
            if row['after_sha256'] is None:
                path.unlink()
            else:
                data = safe_path(PACKAGE / 'payload', row['path']).read_bytes()
                if sha(data) != row['after_sha256']:
                    raise InstallError('Payload modificato durante l’installazione: ' + row['path'])
                atomic_write(path, data, row['mode'])
        verify_installed(root, manifest)
        run_tests(root, manifest)
        verify_installed(root, manifest)
        if stage:
            stage_atomically(root, [r['path'] for r in manifest['files']])
    except BaseException as e:
        failed = []
        for row in reversed(written):
            name = row['path']
            path = safe_path(root, name)
            data, mode = originals[name]
            old_hash = sha(data) if data is not None else None
            try:
                current = file_hash(path)
                if current not in (row['after_sha256'], old_hash):
                    failed.append(name + ' (modifica successiva preservata)')
                    continue
                if data is None:
                    path.unlink(missing_ok=True)
                else:
                    atomic_write(path, data, mode)
                if file_hash(path) != old_hash:
                    failed.append(name)
            except OSError:
                failed.append(name)
        for directory in reversed(created_dirs):
            try:
                directory.rmdir()
            except OSError:
                pass
        if failed:
            raise InstallError(str(e) + '\nRipristino incompleto: ' + ', '.join(failed) +
                               '\nI file originali sono nel backup: ' + str(backup)) from e
        if isinstance(e, KeyboardInterrupt):
            raise InstallError('Installazione interrotta. File della patch ripristinati; nessuno staging applicato.') from e
        raise InstallError(str(e) + '\nFile della patch ripristinati. Nessun commit o push eseguito.') from e
    print(('V8.7.2 già installata; verifica completata.' if not changes else
           'V8.7.2 installata: ' + str(len(changes)) + ' file aggiornati.'))
    if backup:
        print('Backup dei file sostituiti: ' + str(backup))
    if stage:
        print('Staging aggiornato soltanto per i file del manifest. Nessun commit o push eseguito.')
    else:
        print('Nessun file aggiunto allo staging; nessun commit o push eseguito.')

def main(argv=None):
    parser = argparse.ArgumentParser(description='Installazione verificata NutriTrace V8.7.2.')
    parser.add_argument('--repo', help='Cartella del repository; predefinita: directory corrente.')
    parser.add_argument('--check', action='store_true', help='Verifica integrità e compatibilità senza scrivere o eseguire test.')
    parser.add_argument('--stage', action='store_true', help='Dopo tutti i test, git add dei soli file del manifest.')
    args = parser.parse_args(argv)
    if args.check and args.stage:
        parser.error('--check e --stage non possono essere usati insieme.')
    try:
        root, git_dir = repository(args.repo)
        manifest = load_manifest()
        changes = preflight(root, manifest)
        if args.check:
            print('Integrità e compatibilità verificate: ' + str(len(manifest['files'])) +
                  ' file; da aggiornare: ' + str(len(changes)) + '. Nessun file modificato.')
            return 0
        install(root, git_dir, manifest, changes, args.stage)
        return 0
    except (InstallError, OSError) as e:
        print('ERRORE: ' + str(e), file=sys.stderr)
        return 1

if __name__ == '__main__':
    raise SystemExit(main())
'''

TEST_RUNNER = r'''#!/usr/bin/env python3
"""Repeat the release syntax checks and complete dependency-free Node suite."""
import argparse
import sys
from install import InstallError, load_manifest, repository, run_tests

def main():
    parser = argparse.ArgumentParser(description='Ripete i test NutriTrace V8.7.2 senza installare.')
    parser.add_argument('--repo', help='Cartella del repository; predefinita: directory corrente.')
    args = parser.parse_args()
    try:
        root, _ = repository(args.repo)
        run_tests(root, load_manifest())
        return 0
    except (InstallError, OSError) as e:
        print('ERRORE: ' + str(e), file=sys.stderr)
        return 1

if __name__ == '__main__':
    raise SystemExit(main())
'''

README = '''# NutriTrace Coach V8.7.2

Questa patch corregge la V8.7.1 presente sul branch `fix/coach-v86-pantry-achievements`
al commit `05e4a12abd79d5f6458bb9ac79fc530b71aa2516`. La compatibilità è verificata
sul contenuto di ogni file da modificare: il nome del branch da solo non basta.

## Installazione

Dalla cartella del repository, con lo ZIP scaricato al suo interno, esegui:

```sh
unzip -o NutriTrace_Coach_V8_7_2.zip
python3 NutriTrace_Coach_V8_7_2/install.py --check
python3 NutriTrace_Coach_V8_7_2/install.py --stage
```

Sono necessari Python 3.10 o successivo, Git e Node.js 22 o successivo.
L'ultimo comando installa, verifica la sintassi JavaScript, esegue **l'intera suite
`node --test tests/*.test.js`** e solo dopo il successo aggiunge allo staging i file
della patch. **Non crea commit, non effettua push e non esegue merge o deploy.**
Per installare senza staging, ometti `--stage`. Da un'altra directory usa
`--repo /percorso/Nutrichat-V3`.

`--check` verifica tutti gli hash del payload e la compatibilità locale senza
modificare file, creare backup o eseguire test. File già aggiornati a questa stessa
versione sono accettati e non vengono riscritti. Una versione locale sconosciuta,
una modifica non riconosciuta o un payload corrotto interrompe il preflight prima
di qualsiasi scrittura. Non rinominare o modificare il manifest per aggirare il
controllo: conserva le modifiche locali e confrontale con la patch.

I file sostituiti vengono salvati nella directory Git del checkout, sotto
`nutritrace-backups/`. Se un controllo o un test fallisce, l'installer ripristina
soltanto i file della patch e non esegue lo staging. Modifiche simultanee dell'utente
ai medesimi file vengono preservate e segnalate invece di essere sovrascritte.
Durante l'installazione evita di modificare gli stessi file o avviare un altro
installer. Le altre modifiche nel repository e lo staging estraneo al manifest
rimangono invariati. Dati applicativi, file `.env`, credenziali e configurazioni
Vercel non sono contenuti nel pacchetto e non vengono modificati.

## Ripetere i test

Dalla cartella del repository:

```sh
python3 NutriTrace_Coach_V8_7_2/test.py
```

Questo comando ripete la verifica di sintassi e la suite Node completa. Non
installa né effettua staging. I test dei provider usano risposte simulate: non
consumano la quota dei servizi AI. I controlli automatici sulla UI e sul DB reale,
quando presenti nella documentazione di rilascio, sono distinti da questa suite.

Il manifest contiene SHA-256 prima/dopo per ogni file, il commit di base e l'elenco
esatto dei file della patch. Nel payload sono presenti soltanto codice, test,
configurazioni di verifica e documentazione di rilascio. Gli export delle chat
personali non sono inclusi.
'''


def git(repo: Path, *args: str) -> bytes:
    result = subprocess.run(['git', *args], cwd=repo, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace').strip())
    return result.stdout


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


QA_RUNTIME_FILES = {
    'tests/qa-runtime/package.json',
    'tests/qa-runtime/package-lock.json',
    'tests/qa-runtime/.gitignore',
}
QA_REPORT_FILES = {
    'docs/qa-dom-v872.json',
    'docs/qa-install-v872.json',
    'docs/qa-regression-v872.json',
    'docs/qa-visual-v872.json',
}


def excluded(name: str) -> bool:
    path = PurePosixPath(name)
    if path.is_absolute() or '..' in path.parts or '\\' in name:
        return True
    if any(part.startswith('.env') or part in {'.git', 'node_modules', '__pycache__', 'release',
                                               'upload', 'prior_packages'} for part in path.parts):
        return True
    if 'qa-runtime' in path.parts and name not in QA_RUNTIME_FILES:
        return True
    lower = path.name.lower()
    if lower.endswith(('.zip', '.log', '.png', '.jpg', '.jpeg', '.pdf', '.pem', '.key', '.p12', '.pfx')):
        return True
    if lower.startswith(('qa-dom-', 'qa-node-', 'nutritrace-coach-')) and name not in QA_REPORT_FILES:
        return True
    return False


def new_source(name: str) -> bool:
    path = PurePosixPath(name)
    if excluded(name):
        return False
    if name in QA_RUNTIME_FILES or name in QA_REPORT_FILES:
        return True
    if len(path.parts) == 1:
        return path.suffix in {'.js', '.mjs', '.cjs', '.css', '.html'} or name in {'package.json', 'package-lock.json', '.gitignore'}
    if path.parts[0] in {'api', 'tests', 'scripts'}:
        return path.suffix in {'.js', '.mjs', '.cjs', '.json', '.py', '.md', '.txt'}
    if path.parts[0] == 'qa':
        return path.name in {'package.json', 'package-lock.json'} or path.suffix in {'.js', '.cjs', '.mjs'}
    if path.parts[0] == 'docs':
        return path.suffix == '.md' and ('v872' in name.lower() or 'v8_7_2' in name.lower() or 'v8.7.2' in name.lower())
    return name.startswith('.github/workflows/') and path.suffix in {'.yml', '.yaml'}


def read_base(repo: Path, name: str) -> tuple[bytes | None, int]:
    entry = git(repo, 'ls-tree', BASE, '--', name).decode().strip()
    if not entry:
        return None, 0o644
    mode, _, _ = entry.split('\t', 1)[0].split()
    if mode not in {'100644', '100755'}:
        raise RuntimeError('File base non regolare: ' + name)
    return git(repo, 'show', BASE + ':' + name), 0o755 if mode == '100755' else 0o644


def archive_write(archive: zipfile.ZipFile, name: str, content: bytes, mode=0o644):
    item = zipfile.ZipInfo(FOLDER + '/' + name, date_time=(2026, 11, 29, 0, 0, 0))
    item.compress_type = zipfile.ZIP_DEFLATED
    item.external_attr = (0o100000 | mode) << 16
    archive.writestr(item, content)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument('--output', type=Path,
                        help='ZIP destinazione (predefinito: ../release/NutriTrace_Coach_V8_7_2.zip rispetto al repository).')
    args = parser.parse_args()
    repo = Path(git(args.repo.resolve(), 'rev-parse', '--show-toplevel').decode().strip()).resolve()
    args.output = args.output or repo.parent / 'release' / (FOLDER + '.zip')
    git(repo, 'cat-file', '-e', BASE + '^{commit}')
    tracked = {p for p in git(repo, 'diff', '--no-renames', '--name-only', '-z', BASE, '--').decode().split('\x00') if p}
    untracked = {p for p in git(repo, 'ls-files', '--others', '--exclude-standard', '-z').decode().split('\x00') if p}
    paths = sorted({p for p in tracked if not excluded(p)} | {p for p in untracked if new_source(p)})
    files = []
    contents = {}
    for name in paths:
        before, base_mode = read_base(repo, name)
        local = repo / name
        if local.is_symlink() or any(p.is_symlink() for p in local.parents if p != repo.parent):
            raise RuntimeError('File/link non supportato: ' + name)
        if local.exists() and not local.is_file():
            raise RuntimeError('Era atteso un file regolare: ' + name)
        after = local.read_bytes() if local.exists() else None
        if before == after:
            continue
        if after is not None and len(after) > 30 * 1024 * 1024:
            raise RuntimeError('File troppo grande per una patch: ' + name)
        mode = 0o755 if local.exists() and local.stat().st_mode & 0o111 else base_mode
        if mode not in (0o644, 0o755):
            mode = 0o644
        row = {'path': name, 'before_sha256': digest(before) if before is not None else None,
               'after_sha256': digest(after) if after is not None else None,
               'size_bytes': len(after) if after is not None else 0, 'mode': mode}
        files.append(row)
        if after is not None:
            contents[name] = after
    if not files:
        raise RuntimeError('Nessuna modifica da impacchettare.')
    required = {'pantry-v86.js', 'coach-actions-v73.js', 'app-actions-v73.js', 'ai-coach-chat.js',
                'api/coach-chat.js', 'coach-router-v81.js', 'sw.js', 'tests/pantry-v872.test.js'}
    missing = required - {row['path'] for row in files}
    if missing:
        raise RuntimeError('Patch incompleta, file attesi mancanti: ' + ', '.join(sorted(missing)))
    # Refuse a source race instead of publishing a mixture of different iterations.
    for row in files:
        path = repo / row['path']
        current = digest(path.read_bytes()) if path.exists() else None
        if current != row['after_sha256']:
            raise RuntimeError('Sorgente cambiato durante il packaging: ' + row['path'])
    manifest = {'schema': 1, 'product': 'NutriTrace Coach', 'version': VERSION, 'base_commit': BASE,
                'base_branch': 'fix/coach-v86-pantry-achievements',
                'created_at': datetime.now(timezone.utc).isoformat(), 'files': files}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix('.building.zip')
    try:
        with zipfile.ZipFile(temporary, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            archive_write(archive, 'README.md', README.encode())
            archive_write(archive, 'install.py', INSTALLER.encode(), 0o755)
            archive_write(archive, 'test.py', TEST_RUNNER.encode(), 0o755)
            archive_write(archive, 'manifest.json', (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode())
            for row in files:
                if row['after_sha256'] is not None:
                    archive_write(archive, 'payload/' + row['path'], contents[row['path']], row['mode'])
        with zipfile.ZipFile(temporary) as archive:
            error = archive.testzip()
            if error:
                raise RuntimeError('Verifica ZIP fallita: ' + error)
        os.replace(temporary, args.output)
    finally:
        temporary.unlink(missing_ok=True)
    print(json.dumps({'output': str(args.output.resolve()), 'files': len(files),
                      'size_bytes': args.output.stat().st_size,
                      'sha256': digest(args.output.read_bytes()), 'base_commit': BASE}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (OSError, RuntimeError) as exc:
        print('ERRORE: ' + str(exc), file=sys.stderr)
        raise SystemExit(1)
