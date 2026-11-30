#!/usr/bin/env python3
"""Package only the reviewed Indice NutriTrace A–E changes over V8.9.0.

The existing transactional installer is reused unchanged in its safety logic.
No source database file, production Coach module, secret, personal backup or dependency is included.
"""
from __future__ import annotations
import argparse
from datetime import datetime, timezone
import importlib.util
import json
import os
from pathlib import Path
import zipfile

BASE = '90de003a1e848a227eb7ee760db0d2a635cc3aad'
VERSION = '9.1.0'
FOLDER = 'NutriTrace_Indice_AE_V9_1'
BRANCH = 'fix/coach-v86-pantry-achievements'
_spec = importlib.util.spec_from_file_location('reviewed_installer_v89', Path(__file__).with_name('package-coach-v89.py'))
legacy = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(legacy)

SOURCE_FILES = {
    'app.js', 'food-quality-v73.js', 'food-quality-v73.css', 'diary-actions-v73.js',
    'nutritrace-index-client-v90.js', 'index.html', 'sw.js',
    'scripts/abcde-core-v90.js', 'scripts/abcde-taxonomy-v90.js',
    'scripts/abcde-estimates-v90.js', 'scripts/build-nutritrace-index-v90.js',
    'scripts/package-index-v91.py', 'tests/abcde-core-v90.test.js',
    'tests/abcde-taxonomy-v90.test.js', 'tests/abcde-estimates-v90.test.js',
    'tests/index-client-v90.test.js', 'tests/index-v90-db.test.js',
    'tests/dom-index-v90.cjs', 'data/derived/nutritrace-index-v90.json',
    'tests/dom-coach-v872.cjs', 'tests/dom-coach-v89.cjs',
    'docs/STATO_V8_8.md', 'docs/index-v90-release.md', 'docs/index-v90-test.md',
    'docs/index-v90-audit.json', 'docs/index-v90-validation.json',
    'docs/qa-regression-v90.json',
    'scripts/abcde-inference-v91.js', 'scripts/abcde-beverages-v91.js',
    'scripts/validate-inference-v91.js', 'scripts/audit-index-v91.js',
    'tests/abcde-core-v91.test.js', 'tests/abcde-inference-v91.test.js',
    'tests/abcde-taxonomy-v91.test.js', 'tests/abcde-beverages-v91.test.js',
    'tests/index-v91-integration.test.js',
    'docs/index-v91-release.md', 'docs/index-v91-test.md',
    'docs/index-v91-audit.json', 'docs/index-v91-validation.json',
    'docs/index-v91-inference-validation.json', 'docs/index-v91-baseline.json',
    'docs/index-v91-comparison.json', 'docs/index-v91-remaining.json',
    'docs/index-v91-energy-sources.md', 'docs/index-v91-taxonomy-sources.md',
    'docs/qa-regression-v91.json',
}
REQUIRED = SOURCE_FILES - {'diary-actions-v73.js'}
QA_RUNTIME_FILES = legacy.QA_RUNTIME_FILES
INSTALLER = legacy.INSTALLER.replace(legacy.BASE, BASE).replace('8.9.0', VERSION)
INSTALLER = INSTALLER.replace('Usa la V8.8 compatibile', 'Usa la base V8.9.0 compatibile')
TEST_RUNNER = legacy.TEST_RUNNER.replace('8.9.0', VERSION).replace('four mocked React/DB suites', 'five React/DB suites')
_old_dom = "DOM_TESTS = ('tests/dom-coach-v81.cjs', 'tests/dom-coach-v872.cjs',\n             'tests/dom-coach-v89.cjs', 'tests/dom-recipe-v89.cjs')"
_new_dom = "DOM_TESTS = ('tests/dom-coach-v81.cjs', 'tests/dom-coach-v872.cjs',\n             'tests/dom-coach-v89.cjs', 'tests/dom-recipe-v89.cjs', 'tests/dom-index-v90.cjs')"
assert _old_dom in INSTALLER
INSTALLER = INSTALLER.replace(_old_dom, _new_dom)
_old_tests = "    tests = sorted(p.relative_to(root).as_posix() for p in (root / 'tests').glob('*.test.js'))"
assert _old_tests in INSTALLER
INSTALLER = INSTALLER.replace(_old_tests, "    print('Verifica integrale archivio derivato e hash del Master.', flush=True)\n    print(command(['node', 'scripts/build-nutritrace-index-v90.js', '--verify'], root).decode().strip(), flush=True)\n    print(command(['node', 'scripts/audit-index-v91.js', '--verify'], root).decode().strip(), flush=True)\n    print(command(['node', 'scripts/validate-inference-v91.js', '--verify'], root).decode().strip(), flush=True)\n" + _old_tests)

README = '''# Indice NutriTrace A–E V9.1.0

Pacchetto cumulativo: non occorre installare V9.0. Base V8.9.0, commit 90de003a1e848a227eb7ee760db0d2a635cc3aad.
Classificazione massiva migliorata, con inferenze e fonti tracciate in un archivio derivato separato. Il Master originale,
i nutrienti, i dati personali e i file del Coach AI restano invariati.

**Indice NutriTrace A–E non è un Nutri-Score ufficiale.** Le lettere stimate sono
indicate come Stima; le informazioni mancanti e le esclusioni hanno un motivo.
La copertura effettiva, le lettere nuove/ritirate/corrette, i limiti e le fonti sono in docs/index-v91-release.md. Gli alimenti rimasti senza lettera sono elencati in docs/index-v91-remaining.json.

## Installazione in Codespaces

Carica lo ZIP nella cartella della repo Nutrichat-V3, apri il terminale nella repo:

```bash
unzip -o NutriTrace_Indice_AE_V9_1.zip
python3 NutriTrace_Indice_AE_V9_1/install.py --check
python3 NutriTrace_Indice_AE_V9_1/install.py --stage
```

Il controllo preliminare verifica base Git e hash dei file. L'installazione crea
un backup, applica solo i file del manifest, verifica ogni lettera del nuovo
archivio, esegue la suite Node e cinque suite React/DOM con DB reale. Se un
controllo fallisce, ripristina i file. Lo staging riguarda soltanto il manifest;
non crea commit e non esegue push.

Se il controllo segnala una base o un file locale differente, conserva le tue
modifiche: non usare reset --hard per forzare l'installazione.

## Commit e push dopo l'esito positivo

```bash
git diff --cached --stat
git commit -m "feat: improve separate NutriTrace A-E classification index (V9.1.0)"
git push origin fix/coach-v86-pantry-achievements
```

## Ripetere i controlli

```bash
python3 NutriTrace_Indice_AE_V9_1/test.py
```

I report e i backup sono salvati nella cartella Git della repo, senza entrare nei
dati personali. Nessun test di questa patch chiama modelli AI o consuma token.
Leggi TEST.md per la verifica manuale dopo il deploy e il normale aggiornamento
PWA. Non cancellare i dati del sito per aggiornare l'app.
'''

def read_base(repo: Path, name: str):
    entry = legacy.git(repo, 'ls-tree', BASE, '--', name).decode().strip()
    if not entry:
        return None, 0o644
    mode = entry.split()[0]
    if mode not in ('100644', '100755'):
        raise RuntimeError('File base non regolare: ' + name)
    return legacy.git(repo, 'show', BASE + ':' + name), 0o755 if mode == '100755' else 0o644

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    repo = Path(legacy.git(args.repo.resolve(), 'rev-parse', '--show-toplevel').decode().strip())
    if legacy.git(repo, 'rev-parse', 'HEAD').decode().strip() != BASE:
        raise RuntimeError('Il builder richiede la base V8.9 esatta: ' + BASE)
    changed = {p for p in legacy.git(repo, 'diff', '--name-only', '-z', BASE, '--').decode().split('\0') if p}
    unexpected = changed - SOURCE_FILES
    if unexpected:
        raise RuntimeError('Modifiche fuori ambito: ' + ', '.join(sorted(unexpected)))
    files, contents = [], {}
    for name in sorted(SOURCE_FILES):
        before, mode = read_base(repo, name)
        local = repo / name
        if local.is_symlink() or any(p.is_symlink() for p in local.parents if p != repo.parent):
            raise RuntimeError('Link non supportato: ' + name)
        after = local.read_bytes() if local.is_file() else None
        if after == before:
            continue
        if after is None or len(after) > 64 * 1024 * 1024:
            raise RuntimeError('File mancante o troppo grande: ' + name)
        files.append({'path': name, 'before_sha256': legacy.digest(before) if before is not None else None,
                      'after_sha256': legacy.digest(after), 'size_bytes': len(after), 'mode': mode})
        contents[name] = after
    missing = REQUIRED - {row['path'] for row in files}
    if missing:
        raise RuntimeError('Pacchetto incompleto: ' + ', '.join(sorted(missing)))
    verification = {name: legacy.digest((repo / name).read_bytes()) for name in sorted(QA_RUNTIME_FILES)}
    manifest = {'schema': 1, 'product': 'Indice NutriTrace A–E', 'version': VERSION,
                'base_commit': BASE, 'base_branch': BRANCH,
                'created_at': datetime.now(timezone.utc).isoformat(),
                'verification_files': verification, 'files': files}
    output = args.output or repo.parent / 'release' / (FOLDER + '.zip')
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.building.zip')
    def add(archive, name, content, mode=0o644):
        item = zipfile.ZipInfo(FOLDER + '/' + name, date_time=(2026, 11, 30, 0, 0, 0))
        item.compress_type = zipfile.ZIP_DEFLATED
        item.external_attr = (0o100000 | mode) << 16
        archive.writestr(item, content)
    try:
        with zipfile.ZipFile(temporary, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            add(archive, 'README.md', README.encode())
            add(archive, 'TEST.md', (repo / 'docs/index-v91-test.md').read_bytes())
            add(archive, 'install.py', INSTALLER.encode(), 0o755)
            add(archive, 'test.py', TEST_RUNNER.encode(), 0o755)
            add(archive, 'manifest.json', (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode())
            for row in files:
                add(archive, 'payload/' + row['path'], contents[row['path']], row['mode'])
        with zipfile.ZipFile(temporary) as archive:
            if archive.testzip():
                raise RuntimeError('ZIP corrotto.')
        for row in files:
            if legacy.digest((repo / row['path']).read_bytes()) != row['after_sha256']:
                raise RuntimeError('Sorgente modificato durante il packaging: ' + row['path'])
        os.replace(temporary, output)
    finally:
        temporary.unlink(missing_ok=True)
    print(json.dumps({'output': str(output.resolve()), 'files': len(files), 'size_bytes': output.stat().st_size,
                      'sha256': legacy.digest(output.read_bytes()), 'base_commit': BASE}))

if __name__ == '__main__':
    main()
