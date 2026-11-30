#!/usr/bin/env python3
"""Build the reviewed V8.9.0 patch, its hash manifest and transactional installer.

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

BASE = '581cda29f423a4619fc5b80df7145f981ff39a92'
VERSION = '8.9.0'
FOLDER = 'NutriTrace_Coach_V8_9'
BRANCH = 'fix/coach-v86-pantry-achievements'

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
BASE = '581cda29f423a4619fc5b80df7145f981ff39a92'
VERSION = '8.9.0'
QA_RUNTIME_FILES = ('tests/qa-runtime/package.json', 'tests/qa-runtime/package-lock.json',
                    'tests/qa-runtime/.gitignore')
DOM_TESTS = ('tests/dom-coach-v81.cjs', 'tests/dom-coach-v872.cjs',
             'tests/dom-coach-v89.cjs', 'tests/dom-recipe-v89.cjs')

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
    verification = manifest.get('verification_files')
    if not isinstance(verification, dict) or set(verification) != set(QA_RUNTIME_FILES):
        raise InstallError('Manifest del runtime QA assente o incompleto.')
    for name, value in verification.items():
        safe_path(PACKAGE / 'payload', name)
        if not isinstance(value, str) or not re.fullmatch('[0-9a-f]{64}', value):
            raise InstallError('Hash di verifica non valido: ' + name)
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
    head = command(['git', 'rev-parse', 'HEAD'], root).decode().strip()
    if head != BASE:
        problems.append('Base Git diversa da quella verificata: ' + head + ' (attesa ' + BASE + ').')
    indexed = {}
    for record in command(['git', 'ls-files', '--stage', '-z'], root).split(b'\x00'):
        if not record:
            continue
        metadata, name = record.split(b'\t', 1)
        mode, oid, stage = metadata.decode().split()
        indexed.setdefault(os.fsdecode(name), []).append((mode, oid, stage))
    for row in manifest['files']:
        local = safe_path(root, row['path'])
        actual = file_hash(local)
        if actual not in (row['before_sha256'], row['after_sha256']):
            problems.append('Versione locale sconosciuta o modificata: ' + row['path'])
        elif actual != row['after_sha256']:
            changes.append(row)
        # Check the index separately: staged deletions and conflicts are edits too.
        entries = indexed.get(row['path'], [])
        staged_hash = None
        invalid_index = len(entries) > 1
        if entries:
            mode, oid, stage = entries[0]
            invalid_index = invalid_index or mode not in ('100644', '100755') or stage != '0'
            if not invalid_index:
                staged_hash = sha(command(['git', 'cat-file', 'blob', oid], root))
        if invalid_index or staged_hash not in (row['before_sha256'], row['after_sha256']):
            problems.append('Modifica già nello staging da preservare: ' + row['path'])
    changed_names = {row['path'] for row in manifest['files']}
    for name, expected in manifest['verification_files'].items():
        if name not in changed_names and file_hash(safe_path(root, name)) != expected:
            problems.append('Runtime QA diverso dalla versione pinned: ' + name)
    if problems:
        raise InstallError('\n'.join(problems) + '\nNessun file è stato modificato. Usa la V8.8 compatibile oppure conserva e rivedi prima le modifiche locali.')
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

def qa_runtime(root, manifest):
    for name, expected in manifest['verification_files'].items():
        if file_hash(safe_path(root, name)) != expected:
            raise InstallError('Il runtime QA non corrisponde al manifest: ' + name)
    directory = root / 'tests' / 'qa-runtime'
    dependencies = directory / 'node_modules'
    if dependencies.is_symlink():
        raise InstallError('Il runtime QA deve essere locale; node_modules non può essere un collegamento simbolico.')
    lock = json.loads((directory / 'package-lock.json').read_text('utf-8'))
    packages = {name: row for name, row in lock.get('packages', {}).items() if name}
    if not packages or any(not name.startswith('node_modules/') for name in packages):
        raise InstallError('Lockfile QA non valido.')

    def installed():
        try:
            for name, row in packages.items():
                path = directory.joinpath(*PurePosixPath(name).parts) / 'package.json'
                if not path.resolve().is_relative_to(directory.resolve()):
                    return False
                actual = json.loads(path.read_text('utf-8'))
                if actual.get('version') != row.get('version'):
                    return False
            return True
        except (OSError, ValueError):
            return False

    if not installed():
        if not shutil.which('npm'):
            raise InstallError('Il runtime QA manca o non è allineato; installa npm e ripeti. Nessuna API AI è stata chiamata.')
        print('Preparazione runtime QA con npm ci e versioni bloccate nel lockfile.', flush=True)
        result = subprocess.run(['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund'], cwd=directory)
        if result.returncode or not installed():
            raise InstallError('Preparazione runtime QA non riuscita. Verifica npm e l’accesso al registro dei pacchetti.')
    for name, expected in manifest['verification_files'].items():
        if file_hash(safe_path(root, name)) != expected:
            raise InstallError('Il runtime QA è cambiato durante la preparazione: ' + name)
    return dependencies

def run_tests(root, manifest, git_dir=None):
    runtime_check(root)
    dependencies = qa_runtime(root, manifest)
    git_dir = git_dir or repository(root)[1]
    reports = git_dir / 'nutritrace-qa'
    reports.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    reports = Path(tempfile.mkdtemp(prefix='v8.9.0-' + stamp + '-', dir=reports))
    env = dict(os.environ, NUTRITRACE_JSDOM=str(dependencies / 'jsdom'),
               NUTRITRACE_REACT_VENDOR=str(dependencies))
    env.pop('NUTRITRACE_QA_FILTER', None)
    syntax = [r['path'] for r in manifest['files'] if r['after_sha256'] is not None
              and Path(r['path']).suffix in ('.js', '.cjs', '.mjs')]
    print('Verifica sintassi JavaScript: ' + str(len(syntax)) + ' file.', flush=True)
    for name in syntax:
        command(['node', '--check', name], root)
    tests = sorted(p.relative_to(root).as_posix() for p in (root / 'tests').glob('*.test.js'))
    if not tests:
        raise InstallError('Suite di regressione assente.')
    print('Suite completa Node: ' + str(len(tests)) + ' file di test.', flush=True)
    result = subprocess.run(['node', '--test', *tests], cwd=root, env=env)
    if result.returncode:
        raise InstallError('Suite di regressione fallita (exit ' + str(result.returncode) + ').')
    summary = {'version': VERSION, 'base_commit': BASE, 'node_test_files': len(tests),
               'dom': [], 'live_models_tested': False}
    for name in DOM_TESTS:
        if not safe_path(root, name).is_file():
            raise InstallError('Suite DOM richiesta assente: ' + name)
        output = reports / (Path(name).stem + '.json')
        env['NUTRITRACE_QA_OUTPUT'] = str(output)
        print('Suite DOM React e DB reale: ' + name, flush=True)
        result = subprocess.run(['node', name], cwd=root, env=env)
        if result.returncode:
            raise InstallError('Suite DOM fallita: ' + name + '. Report: ' + str(output))
        try:
            report = json.loads(output.read_text('utf-8'))
            checks = report.get('checks', [])
            passed = checks and all(row.get('status') == 'PASS' for row in checks)
            if report.get('status') != 'PASS' or not passed:
                raise ValueError('report privo di esito PASS completo')
        except (OSError, ValueError, TypeError, AttributeError) as error:
            raise InstallError('Report DOM assente o non valido: ' + str(output)) from error
        summary['dom'].append({'test': name, 'status': 'PASS', 'checks': len(checks)})
    summary['status'] = 'PASS'
    (reports / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2) + '\n', 'utf-8')
    print('Tutti i controlli superati. Report di collaudo: ' + str(reports), flush=True)

def git_index_path(root):
    raw = command(['git', 'rev-parse', '--git-path', 'index'], root).decode().strip()
    path = Path(raw)
    return path if path.is_absolute() else root / path

def stage_atomically(root, manifest):
    # Stage against a private index, then publish it with the ordinary Git index lock.
    # This leaves the real index unchanged if git add fails.
    index = git_index_path(root)
    lock = index.with_name(index.name + '.lock')
    fd = None
    temporary = None
    try:
        fd = os.open(lock, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        original = index.read_bytes() if index.exists() else None
        # Recheck while the Git lock is held: an edit staged during the tests
        # must be preserved, even when its working file was restored afterwards.
        preflight(root, manifest)
        verify_installed(root, manifest)
        tmp_fd, temporary = tempfile.mkstemp(prefix='nutritrace-index-', dir=index.parent)
        os.close(tmp_fd)
        if original is not None:
            Path(temporary).write_bytes(original)
        else:
            os.unlink(temporary)
        env = dict(os.environ, GIT_INDEX_FILE=str(temporary))
        names = [row['path'] for row in manifest['files']]
        command(['git', 'add', '--', *names], root, env=env)
        for row in manifest['files']:
            result = subprocess.run(['git', 'show', ':' + row['path']], cwd=root, env=env, capture_output=True)
            indexed = sha(result.stdout) if result.returncode == 0 else None
            if indexed != row['after_sha256']:
                raise InstallError('File cambiato durante lo staging: ' + row['path'])
        verify_installed(root, manifest)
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
        backup = Path(tempfile.mkdtemp(prefix='v8.9.0-' + stamp + '-', dir=base_dir))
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
        run_tests(root, manifest, git_dir)
        verify_installed(root, manifest)
        if stage:
            stage_atomically(root, manifest)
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
    print(('V8.9.0 già installata; verifica completata.' if not changes else
           'V8.9.0 installata: ' + str(len(changes)) + ' file aggiornati.'))
    if backup:
        print('Backup dei file sostituiti: ' + str(backup))
    if stage:
        print('Staging aggiornato soltanto per i file del manifest. Nessun commit o push eseguito.')
    else:
        print('Nessun file aggiunto allo staging; nessun commit o push eseguito.')

def main(argv=None):
    parser = argparse.ArgumentParser(description='Installazione verificata NutriTrace V8.9.0.')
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
"""Repeat syntax checks, the complete Node suite and four mocked React/DB suites."""
import argparse
import sys
from install import InstallError, load_manifest, repository, run_tests

def main():
    parser = argparse.ArgumentParser(description='Ripete i test NutriTrace V8.9.0 senza installare.')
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

README = '''# NutriTrace Coach V8.9.0

Questa patch corregge la V8.8 presente sul branch `fix/coach-v86-pantry-achievements`
al commit `581cda29f423a4619fc5b80df7145f981ff39a92`. Il preflight richiede esattamente
questo HEAD e verifica il contenuto di ogni file interessato. Il nome del branch
da solo non basta; l'installer non cambia branch.

## Installazione

Dalla cartella del repository, con lo ZIP scaricato al suo interno, esegui:

```sh
unzip -o NutriTrace_Coach_V8_9.zip
python3 NutriTrace_Coach_V8_9/install.py --check
python3 NutriTrace_Coach_V8_9/install.py --stage
```

Sono necessari Python 3.10 o successivo, Git e Node.js 22 o successivo. Se il
runtime dei test non è già installato nelle versioni previste, servono anche npm e
accesso al registro dei pacchetti: l'installer esegue `npm ci --ignore-scripts
--no-audit --no-fund` dentro `tests/qa-runtime`, usando il lockfile del progetto.
Il runtime conserva la sua versione 8.7.2: jsdom 26.1.0 e React/ReactDOM 18.3.1
sono gli stessi pacchetti pinned già usati dai test precedenti.

L'ultimo comando installa, verifica la sintassi JavaScript, esegue **tutti i file
`tests/*.test.js` e le quattro suite DOM v81, v872, v89 e recipe-v89** e solo dopo
il successo aggiunge allo staging i file della patch. **Non crea commit, non
effettua push e non esegue merge o deploy.**
Per installare senza staging, ometti `--stage`. Da un'altra directory usa
`--repo /percorso/Nutrichat-V3`.

`--check` verifica tutti gli hash del payload e la compatibilità locale senza
modificare file, creare backup o eseguire test. File già aggiornati a questa stessa
versione sono accettati e non vengono riscritti, purché HEAD sia ancora il commit
di base. Un HEAD diverso, una modifica non riconosciuta, uno staging incompatibile
(comprese cancellazioni o conflitti), un runtime QA non corrispondente al manifest
o un payload corrotto interrompono il preflight prima di qualsiasi scrittura.
Conserva le modifiche locali e confrontale con la patch se il preflight le segnala.

I file sostituiti vengono salvati nella directory Git del checkout, sotto
`nutritrace-backups/`. Se un controllo o un test fallisce, l'installer ripristina
soltanto i file della patch e non esegue lo staging. Modifiche simultanee dell'utente
ai medesimi file vengono preservate e segnalate invece di essere sovrascritte.
Durante l'installazione evita di modificare gli stessi file o avviare un altro
installer. Le altre modifiche nel repository e lo staging estraneo al manifest
rimangono invariati. Dati applicativi, file `.env`, credenziali e configurazioni
Vercel non sono contenuti nel pacchetto e non vengono modificati.

I report sintetici dei test sono salvati nella directory Git, sotto
`nutritrace-qa/`, fuori dai file da committare. Le dipendenze QA rimangono nella
cartella ignorata `tests/qa-runtime/node_modules`; un rollback conserva questa
cache e i report utili per diagnosticare il problema, ripristinando i file della
patch. Un filtro di test eventualmente presente nell'ambiente viene disabilitato
per eseguire sempre tutte le prove previste dal pacchetto.

## Ripetere i test

Dalla cartella del repository:

```sh
python3 NutriTrace_Coach_V8_9/test.py
```

Questo comando ripete la sintassi, la suite Node completa e tutte e quattro le
suite DOM con React, stato persistito e database alimentare del progetto. Non
installa la patch né effettua staging; può predisporre le dipendenze QA mancanti.
Le risposte AI sono simulate: **non chiama provider reali e non consuma token AI**.
Queste prove verificano gli effetti del codice e i contratti delle risposte; non
dimostrano la qualità di un modello live, la disponibilità delle quote, la
configurazione di un deployment o il comportamento visivo su ogni dispositivo.

Il manifest contiene SHA-256 prima/dopo per ogni file, il commit di base e l'elenco
esatto dei file della patch. Nel payload sono presenti soltanto codice, test,
configurazioni di verifica e documentazione di rilascio. Gli export delle chat
personali non sono inclusi.

Le modifiche applicative e i limiti sono descritti in `docs/coach-v89-release.md`.
`docs/STATO_V8_8.md` conserva il punto di partenza: Coach AI da correggere e
Nutri-Score per ciascun cibo del database ancora da implementare. Questa patch
non introduce il sistema Nutri-Score.
'''

TEST_GUIDE = '''# Collaudo NutriTrace Coach V8.9.0

## Suite automatica inclusa

```sh
python3 NutriTrace_Coach_V8_9/test.py --repo /percorso/Nutrichat-V3
```

Il runner esegue in sequenza:

1. Controllo SHA-256 del runtime QA pinned e preparazione delle dipendenze mancanti.
2. `node --check` per tutti i file JavaScript della patch.
3. `node --test` per tutti i file `tests/*.test.js` presenti nel checkout.
4. `tests/dom-coach-v81.cjs`: foto, ricette, isolamento dei dati e consenso.
5. `tests/dom-coach-v872.cjs`: regressioni precedenti, flussi di dispensa/spesa,
   conferma delle azioni e rimozione dei probe di connessione.
6. `tests/dom-coach-v89.cjs`: conversazione completa, letture, pronomi, quantità,
   conferma/modifica/scarto, annulla/ripeti, revoca del consenso in attesa,
   residuo della spesa, TTS e persistenza dopo ricarica.
7. `tests/dom-recipe-v89.cjs`: cacao corretto, tabelle di variante indipendenti,
   massa/calorie verificate, revisione limitata e ricalcolo dopo modifica.

Ogni DOM deve terminare con exit 0, un report PASS e nessun controllo fallito.
I report vengono scritti sotto `.git/nutritrace-qa/` (nella directory Git reale
anche per un worktree). L'installer esegue lo stesso collaudo prima dello staging.
Tutte le risposte AI sono simulate, mentre React, database e persistenza sono reali.
La suite non effettua chiamate AI live, non consuma quote e non certifica la
correttezza futura di ogni risposta di un provider.

## Verifica manuale con dati di prova

Usa l'ambiente demo o un profilo di prova. Le variazioni devono essere applicate
solo dopo la conferma e devono restare coerenti dopo una ricarica.

| Passo | Messaggio o azione | Risultato da controllare |
| --- | --- | --- |
| 1 | Ho appena fatto la spesa, mettimi in dispensa 500 g di riso, 6 uova, 1 litro di latte e 500 g di farina. | Un'unica proposta per la dispensa; dopo conferma quattro alimenti, nessuna voce nel diario. |
| 2 | Del riso che ti ho detto prima ne ho utilizzati 100 g. Poi: Togli altri 50 g. | Dopo le due conferme il riso passa da 500 a 400 a 350 g. |
| 3 | Ho usato 2 uova. Poi: Quante me ne rimangono di uova? | Quattro uova; la lettura non crea alimenti o azioni. |
| 4 | Di farina me ne sono rimasti 200 g. | Imposta il totale a 200 g, senza aggiungerne 200. |
| 5 | Ora 100 g di riso. Se chiede il verso, leggi prima le uova e poi rispondi: Aggiungere. | La proposta mantiene riso e 100 g anche dopo la lettura intermedia. |
| 6 | Aggiungi 100 g di pasta cotta in dispensa. Poi: Aggiungi 200 g di pasta cruda. | Due alimenti distinti, nessun abbinamento alla pasta con ragù. |
| 7 | Metti 250 ml di panna in dispensa. Poi: Sono rimasti 150 ml di panna. | Il totale diventa 150 ml; eventuale conversione in grammi è indicata come stima. |
| 8 | Togli tutte le uova, sottrai 50 g di farina e aggiungi 3 mele. | Una proposta con tre operazioni diverse; la frase non diventa nome di alimento. |
| 9 | Annulla l'ultima modifica. Poi: Ripeti l'operazione. | I saldi vengono ripristinati una volta e poi riapplicati una volta, con conferma. |
| 10 | Mostrami tutta la dispensa. | Legge i dati salvati; nessuna frase della domanda viene cercata come cibo. |
| 11 | Apri Modifica su una proposta da aggiunta 100 g, cambia a sottrazione 150 g; premi Aggiorna anteprima e poi conferma. | La conferma è disabilitata mentre l'editor è aperto. Dopo Aggiorna anteprima si possono confermare soltanto quantità e verso aggiornati. |
| 12 | Scarta una proposta, cambia argomento e poi scrivi: Aggiungere. | La vecchia proposta non si riattiva. |
| 13 | Crea una spesa di 500 g di riso e trasferiscine 300 g. Chiedi quanto resta nella spesa, non nella dispensa. | Spesa residua 200 g; il riferimento negato alla dispensa non cambia il bersaglio. |
| 14 | Chiedi una variante brownie con peso uguale e almeno 30% di calorie in meno. | Ingredienti risolti nel DB, somma grammi e calorie locali coerenti; se il vincolo fallisce viene dichiarato, senza conferma inventata. |

Per una foto verifica anche la fase vision nel dettaglio del consumo: il modello
effettivamente usato dipende da disponibilità e routing; non si deve dedurre dal
solo nome del modello mostrato nei totali. Questa prova manuale invia la foto al
provider configurato e usa la sua quota; non fa parte del runner automatico.

Se un caso fallisce, conserva messaggio esatto, versione mostrata, proposta,
ricevuta della conferma e stato effettivo del dato. Una frase dell'assistente da
sola non dimostra che una modifica sia stata salvata.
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
    'docs/qa-regression-v89.json',
}
RELEASE_DOCS = {'docs/STATO_V8_8.md', 'docs/coach-v89-release.md'}


def excluded(name: str) -> bool:
    path = PurePosixPath(name)
    if path.is_absolute() or '..' in path.parts or '\\' in name:
        return True
    if any(part.startswith('.env') or part in {'.git', 'node_modules', '__pycache__', 'release',
                                               'upload', 'prior_packages', 'inputs', 'audit'} for part in path.parts):
        return True
    if 'qa-runtime' in path.parts and name not in QA_RUNTIME_FILES:
        return True
    lower = path.name.lower()
    if lower.endswith(('.zip', '.log', '.png', '.jpg', '.jpeg', '.pdf', '.pem', '.key', '.p12', '.pfx')):
        return True
    if lower in {'agents.md', 'skill.md', 'claude.md', 'copilot-instructions.md'}:
        return True
    if path.parts[0] == 'docs' and name not in QA_REPORT_FILES | RELEASE_DOCS:
        return True
    if lower.startswith(('qa-', 'nutritrace-coach-', 'coach-regressions')) and name not in QA_REPORT_FILES:
        return True
    return False


def new_source(name: str) -> bool:
    path = PurePosixPath(name)
    if excluded(name):
        return False
    if name in QA_RUNTIME_FILES | QA_REPORT_FILES | RELEASE_DOCS:
        return True
    if len(path.parts) == 1:
        return path.suffix in {'.js', '.mjs', '.cjs', '.css', '.html'} or name in {'package.json', 'package-lock.json', '.gitignore'}
    if path.parts[0] in {'api', 'tests', 'scripts'}:
        return path.suffix in {'.js', '.mjs', '.cjs', '.py'}
    if path.parts[0] == 'qa':
        return path.name in {'package.json', 'package-lock.json'} or path.suffix in {'.js', '.cjs', '.mjs'}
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
    item = zipfile.ZipInfo(FOLDER + '/' + name, date_time=(2026, 11, 30, 0, 0, 0))
    item.compress_type = zipfile.ZIP_DEFLATED
    item.external_attr = (0o100000 | mode) << 16
    archive.writestr(item, content)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument('--output', type=Path,
                        help='ZIP destinazione (predefinito: ../release/NutriTrace_Coach_V8_9.zip rispetto al repository).')
    args = parser.parse_args()
    repo = Path(git(args.repo.resolve(), 'rev-parse', '--show-toplevel').decode().strip()).resolve()
    args.output = args.output or repo.parent / 'release' / (FOLDER + '.zip')
    git(repo, 'cat-file', '-e', BASE + '^{commit}')
    if git(repo, 'rev-parse', 'HEAD').decode().strip() != BASE:
        raise RuntimeError('Il builder richiede HEAD sulla base V8.8 esatta: ' + BASE)
    tracked = {p for p in git(repo, 'diff', '--no-renames', '--name-only', '-z', BASE, '--').decode().split('\x00') if p}
    untracked = {p for p in git(repo, 'ls-files', '--others', '--exclude-standard', '-z').decode().split('\x00') if p}
    paths = sorted(p for p in tracked | untracked if new_source(p))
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
    required = {'pantry-v86.js', 'coach-actions-v73.js', 'ai-coach-chat.js', 'api/coach-chat.js',
                'coach-router-v81.js', 'coach-food-resolver-v81.js', 'coach-client-v81.js',
                'coach-prompt-v81.js', 'coach-recipe-v737.js', 'sw.js', 'index.html',
                'coach-inventory-v89.js', 'coach-inventory-client-v89.js', 'coach-recipe-targets-v89.js',
                'tests/dom-coach-v81.cjs', 'tests/dom-coach-v872.cjs', 'tests/dom-coach-v89.cjs',
                'tests/dom-recipe-v89.cjs', 'tests/food-recipe-v89.test.js',
                'tests/inventory-v89-actions.test.js', 'tests/inventory-v89-api.test.js',
                'tests/inventory-v89-contract.test.js', 'tests/inventory-v89-review.test.js',
                'tests/recipe-targets-v89.test.js', 'scripts/package-coach-v89.py'} | RELEASE_DOCS | QA_REPORT_FILES
    missing = required - {row['path'] for row in files}
    if missing:
        raise RuntimeError('Patch incompleta, file attesi mancanti: ' + ', '.join(sorted(missing)))
    # Refuse a source race instead of publishing a mixture of different iterations.
    for row in files:
        path = repo / row['path']
        current = digest(path.read_bytes()) if path.exists() else None
        if current != row['after_sha256']:
            raise RuntimeError('Sorgente cambiato durante il packaging: ' + row['path'])
    verification = {name: digest((repo / name).read_bytes()) for name in sorted(QA_RUNTIME_FILES)}
    manifest = {'schema': 1, 'product': 'NutriTrace Coach', 'version': VERSION, 'base_commit': BASE,
                'base_branch': BRANCH, 'verification_files': verification,
                'created_at': datetime.now(timezone.utc).isoformat(), 'files': files}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix('.building.zip')
    try:
        with zipfile.ZipFile(temporary, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            archive_write(archive, 'README.md', README.encode())
            archive_write(archive, 'TEST.md', TEST_GUIDE.encode())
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
        for row in files:
            path = repo / row['path']
            current = digest(path.read_bytes()) if path.exists() else None
            if current != row['after_sha256']:
                raise RuntimeError('Sorgente cambiato prima della pubblicazione ZIP: ' + row['path'])
        for name, expected in verification.items():
            if digest((repo / name).read_bytes()) != expected:
                raise RuntimeError('Runtime QA cambiato durante il packaging: ' + name)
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
