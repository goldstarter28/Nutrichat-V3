#!/usr/bin/env python3
"""Read-only audit of Master numeric zero/missing semantics; prints JSON, edits nothing."""
from pathlib import Path
import collections
import hashlib
import json

root = Path(__file__).resolve().parents[1]
db = root / 'data' / 'master'
index_bytes = (db / 'index.json').read_bytes()
rows = json.loads(index_bytes)
manifest = json.loads((db / 'manifest.json').read_text())
by_id = {str(row['id']): row for row in rows}
counts = collections.Counter()
zero_counts = collections.Counter()
zero_status_counts = collections.Counter()
records = {}
for path in sorted((db / 'chunks').glob('*.json')):
    chunk = json.loads(path.read_text())
    counts['chunks'] += 1
    counts['foods'] += len(chunk)
    records.update(chunk)
    for detail in chunk.values():
        counts['explicit_nd_fields'] += len(detail.get('nd', {}))
        for nutrient, value in detail.get('n', {}).items():
            counts['numeric_fields'] += 1
            amount = value[0]
            if isinstance(amount, (int, float)) and not isinstance(amount, bool):
                if amount == 0:
                    counts['numeric_zeros'] += 1
                    zero_counts[nutrient] += 1
                    zero_status_counts[str(value[2]) if len(value) > 2 else "unspecified"] += 1
            else:
                counts['invalid_numeric_fields'] += 1
macro_ids = {
    'kcal': ['energy_kcal'], 'protein': ['protein'],
    'carbs': ['carbohydrate_available', 'carbohydrate_total'],
    'fat': ['fat_total'], 'fiber': ['fiber'],
}
examples = []
for food_id in ['13898', '6673', '174', '28657', '28246', '6674', '38283', '7241', '38174', '28646', '37278', '5165', '16190']:
    if food_id not in by_id or food_id not in records:
        continue
    row, detail = by_id[food_id], records[food_id]
    fields = {}
    for label, ids in macro_ids.items():
        found = next(((key, detail['n'][key]) for key in ids if key in detail.get('n', {})), None)
        fields[label] = {
            'value': found[1][0] if found else None,
            'canonical_id': found[0] if found else None,
            'source_array': found[1] if found else None,
            'missing_statuses': {key: detail['nd'][key] for key in ids if key in detail.get('nd', {})},
        }
    examples.append({'id': 'db:' + food_id, 'name': row['name'], 'chunk': row['chunk'], 'fields': fields})
print(json.dumps({
    'schema': 'nutritrace-v84-zero-audit-v1',
    'index_sha256': hashlib.sha256(index_bytes).hexdigest(),
    'manifest_runtime_version': manifest['runtime_version'],
    'counts': dict(counts),
    'zero_counts_by_nutrient': dict(sorted(zero_counts.items())),
    'zero_counts_by_status': dict(sorted(zero_status_counts.items())),
    'incident_foods': examples,
    'conclusion': 'I valori numerici zero presenti nel Master sono distinti dai campi assenti o N/D. Questo audit non autorizza a riempire gli assenti con zero. I chunk runtime non contengono tutte le osservazioni originali: eventuali omissioni nella rigenerazione del Master richiedono le fonti a monte.',
}, ensure_ascii=False, indent=2))
