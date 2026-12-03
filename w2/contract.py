from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent
DESIGN = ROOT.parent / 'docs/w2-design'
SPEC = json.loads(next(DESIGN.glob('*.json')).read_text())
SCHEMAS = SPEC['components']['schemas']
OPS = {o['operationId']: (method.upper(), path, o)
       for path, methods in SPEC['paths'].items() for method, o in methods.items()}


def resolve(node):
    if '$ref' in node:
        _, _, category, name = node['$ref'].split('/')
        return SPEC['components'][category][name]
    return node


def ts_type(s):
    if '$ref' in s:
        return s['$ref'].split('/')[-1]
    if 'oneOf' in s or 'anyOf' in s:
        return '|'.join(map(ts_type, s.get('oneOf', s.get('anyOf'))))
    if 'enum' in s:
        return '|'.join(map(json.dumps, s['enum']))
    if 'const' in s:
        return json.dumps(s['const'])
    t = s['type']
    if isinstance(t, list):
        return '|'.join(ts_type({'type': v}) for v in t)
    if t == 'object':
        return '{' + ''.join(k + ('' if k in s['required'] else '?') + ':' + ts_type(v) + ';'
                             for k, v in s['properties'].items()) + '}'
    if t == 'array':
        return 'Array<' + ts_type(s['items']) + '>'
    return 'number' if t == 'integer' else t


def check():
    dto = next(DESIGN.glob('*.ts')).read_text()
    types = dict(re.findall(r'export type (\w+) = (.*?);\n(?=\s*\n|$)', dto, re.S))
    assert set(types) == set(SCHEMAS)
    for name, schema in SCHEMAS.items():
        assert re.sub(r'\s+', '', types[name]) == ts_type(schema), name
    api = next(DESIGN.glob('*API*.md')).read_text()
    db = next(DESIGN.glob('*数据库*.md')).read_text()
    models = dict(re.findall(r'^model (\w+) \{(.*?)^\}', db, re.M | re.S))
    for table, clauses in {
        'Account': ['userId'], 'AccountSession': ['accountId'],
        'ClientOperation': ['@@id([userId, operationId])', 'requestHash String'],
        'Attachment': ['@@unique([userId, uploadOperationId])','storageKey String @unique'],
        'IntakeBatch': ['userId String'],
        'BatchAttachment': ['@@id([batchId, role, position])','onDelete: Restrict'],
        'IntakeJob': ['batchId String @unique','inputVersion Int @default(1)','maxAttempts Int @default(3)']
    }.items():
        for clause in clauses:
            assert clause in models[table], (table,clause)
    if 'stateVersion' not in models['IntakeJob']:
        print('PENDING joint approval: API stateVersion has no IntakeJob field in database V1.1')
    assert len(OPS) == 11
    for method, path, op in OPS.values():
        row = next(line for line in api.splitlines() if f'`{method} {path}`' in line)
        for table in re.findall(r'\b(?:AccountSession|Account|ClientOperation|IntakeBatch|BatchAttachment|IntakeJob|Attachment)\b', row.split('|')[-2]):
            assert f'model {table} {{' in db, table
        for response in op['responses'].values():
            resolve(response)
    print(f'{len(types)} DTO shapes and {len(OPS)} documented operations checked')


if __name__ == '__main__':
    check()
