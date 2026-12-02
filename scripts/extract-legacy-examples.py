"""Convert AppSTPA sample databases from a legacy checkout to portable fixtures.

Usage: python3 scripts/extract-legacy-examples.py /path/to/legacy/checkout
"""
import base64
import collections
import datetime as dt
import hashlib
import json
from pathlib import Path, PureWindowsPath
import sqlite3
import sys
import uuid

BASE = Path(__file__).resolve().parents[1]
KINDS = ('controller', 'actuator', 'controlled_process', 'sensor', 'input', 'output',
         'external_system', 'algorithm', 'process_model', 'environmental_disturbance', 'controller')
UCA_TYPES = ('provided_in_wrong_order', 'provided_too_early', 'provided_too_late',
             'not_provided', 'provided', 'applied_too_long', 'stopped_too_soon')
DFD = ('external_entity', 'data_flow', 'data_store', 'process')
RESOURCES = ('application', 'interface_io', 'memory', 'operating_system', 'physical_link', 'processor', 'storage')
STAMPS = ('%d/%m/%Y %H:%M:%S', '%Y_%m_%d_%H_%M_%S')
CATEGORY = {
    'Unsafe controller behavior': 'unsafe_controller_behavior',
    'Causes of inadequate feedback/information': 'inadequate_feedback',
    'Control path': 'control_path',
    'Other factors related to the controlled process': 'controlled_process_factors',
}


def iso(value):
    for pattern in STAMPS:
        try:
            return dt.datetime.strptime(value, pattern).isoformat(timespec='milliseconds') + 'Z'
        except ValueError:
            continue
    raise ValueError(f'Unrecognized timestamp: {value}')


def convert(root, db, project_id, slug, title=None):
    with sqlite3.connect((root / 'Database' / db).as_uri() + '?mode=ro', uri=True) as conn:
        conn.row_factory = sqlite3.Row
        source = {
            row['name']: [dict(r) for r in conn.execute(f'SELECT * FROM "{row["name"]}" ORDER BY rowid')]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name <> 'sqlite_sequence'")
        }

    project = next(row for row in source['projects'] if row['id'] == project_id)
    created = iso(project['begin_date'])
    updated = iso(project.get('edited_date') or project['begin_date'])
    timestamp = int(dt.datetime.fromisoformat(created).timestamp() * 1000)
    maps = collections.defaultdict(dict)

    def uid(table, legacy_id):
        hashed = int.from_bytes(hashlib.sha256(f'{db}/{project_id}/{table}/{legacy_id}'.encode()).digest()[:10], 'big')
        number = ((timestamp << 80) | (7 << 76) | ((hashed >> 64 & 0xFFF) << 64)
                  | (2 << 62) | (hashed & ((1 << 62) - 1)))
        return str(uuid.UUID(int=number))

    def rows(table, project_only=True):
        return [r for r in source.get(table, []) if not project_only or r.get('id_project') == project_id]

    project_key = uid('projects', project_id)
    data = {table: [] for table in (
        'project_goals', 'project_assumptions', 'project_attachments', 'losses', 'hazards', 'hazard_losses',
        'safety_constraints', 'safety_constraint_hazards', 'components', 'component_links', 'responsibilities',
        'responsibility_constraints', 'control_actions', 'link_control_actions', 'process_variables',
        'variable_values', 'link_variables', 'ucas', 'uca_context_conditions', 'uca_hazards',
        'loss_scenario_requirements', 'stride_requirements', 'stride_requirement_imports', 'business_requirements',
        'resource_requirement_allocations', 'consolidated_resource_requirements', 'requirement_interactions'
    )}

    def put(table, legacy_id, project_owned=True, **fields):
        key = uid(table, legacy_id)
        maps[table][legacy_id] = key
        row = dict(id=key, **fields)
        if project_owned:
            row['project_id'] = project_key
        data[table].append(row)

    def mapping(table, key):
        return maps[table].get(key)

    def join(table, **columns):
        if all(columns.values()) and columns not in data[table]:
            data[table].append(columns)

    def meta(row):
        return {key: row.get(key) or '' for key in ('mechanism', 'performance_req')}

    for table, legacy, order, prefix in (
        ('project_goals', 'goals', 'id_goal', 'G'), ('project_assumptions', 'assumptions', 'id_assumption', 'A'),
        ('losses', 'losses', 'id_loss', 'L'), ('hazards', 'hazards', 'id_hazard', 'H'),
        ('safety_constraints', 'safety_constraints', 'id_safety_constraint', 'SSC'),
    ):
        for index, row in enumerate(rows(legacy), 1):
            number = row[order] or index
            put(table, row['id'], sort_order=number, code=f'{prefix}-{number}', description=row['description'] or '')
    for row in rows('hazards_losses'):
        join('hazard_losses', hazard_id=mapping('hazards', row['id_hazard']), loss_id=mapping('losses', row['id_loss']))
    for row in rows('safety_constraints_hazards'):
        join('safety_constraint_hazards', constraint_id=mapping('safety_constraints', row['id_constraint']),
             hazard_id=mapping('hazards', row['id_hazard']))

    for row in rows('project_files'):
        path = root / 'Files' / PureWindowsPath(row['file_path']).name
        if 1 <= row['order_file'] <= 3 and path.exists():
            put('project_attachments', row['id'], slot_order=row['order_file'], filename=path.name,
                mime_type='image/png' if path.suffix.lower() == '.png' else 'image/jpeg',
                data=base64.b64encode(path.read_bytes()).decode(), created_at=iso(row['creation_date']))

    components = rows('components')
    component_rows = {row['id']: row for row in components}
    roots = [row for row in components if row['comp_father'] not in component_rows or row['id_thing'] in (1, 2, 3, 4, 11)]
    grid = {row['id']: dict(x=(i % 3) * 245, y=(i // 3) * 160) for i, row in enumerate(roots)}
    for row in components:
        parent = row['comp_father'] if row not in roots else None
        put('components', row['id'], parent_id=uid('components', parent) if parent else None, name=row['name'],
            kind=KINDS[row['id_thing'] - 1], is_human=int(row.get('is_human') == 1), description='',
            is_external=int(row['is_external_component'] == 1),
            dfd_kind=DFD[row['id_stride_dfd'] - 1] if row.get('id_stride_dfd') in (1, 3, 4) else None,
            ui_json=json.dumps(grid.get(row['id'], {}), separators=(',', ':')))

    endpoints = {}
    pairs = {}
    for row in rows('components_links', False):
        source_id = mapping('components', row['id_component_src'])
        target_id = mapping('components', row['id_component_dst'])
        if source_id and target_id:
            pair = (source_id, target_id)
            endpoints[row['id']] = (row['id_component_src'], row['id_component_dst'])
            if pair in pairs:
                maps['component_links'][row['id']] = pairs[pair]
                continue
            put('component_links', row['id'], source_id=source_id, target_id=target_id, dfd_kind='data_flow',
                is_trust_boundary=int(row.get('is_bound_trust') == 1), label='', ui_json='{}')
            pairs[pair] = mapping('component_links', row['id'])

    for index, row in enumerate(rows('responsibility'), 1):
        if controller := mapping('components', row['id_controller']):
            number = row['id_screen'] or index
            put('responsibilities', row['id'], controller_id=controller, sort_order=number,
                code=f'R-{number}', description=row['description'] or '')
    for row in rows('responsibility_ssc', False):
        join('responsibility_constraints', responsibility_id=mapping('responsibilities', row['id_responsibility']),
             constraint_id=mapping('safety_constraints', row['id_constraint']))

    for row in rows('actions_component'):
        if controller := mapping('components', row['id_component_src']):
            put('control_actions', row['id'], controller_id=controller, name=row['name'], description='')
    for row in rows('variables'):
        if component := mapping('components', row['id_component']):
            put('process_variables', row['id'], component_id=component, name=row['name'])
    positions = collections.Counter()
    value_owners = {}
    for row in rows('variables_values', False):
        if (variable := mapping('process_variables', row['id_variable'])) and (row['value'] or '').strip():
            positions[variable] += 1
            put('variable_values', row['id'], False, variable_id=variable, sort_order=positions[variable], value=row['value'])
            value_owners[row['id']] = row['id_variable']
    for row in rows('components_links_var', False):
        link = mapping('component_links', row['id_link'])
        join('link_control_actions', link_id=link, control_action_id=mapping('control_actions', row['id_act']))
        join('link_variables', link_id=link, variable_id=mapping('process_variables', row['id_var']))

    action_owners = {r['id']: r['id_component_src'] for r in rows('actions_component')}
    counts = collections.Counter()
    for row in rows('saf_uca', False):
        controller = mapping('components', row['id_controller'])
        action = mapping('control_actions', row['id_control_action'])
        if controller and action and action_owners[row['id_control_action']] == row['id_controller']:
            origin = 'cell' if row['uca_origin'] == 'cell' or not row['is_hazardous'] else 'rule'
            prefix = 'NH' if not row['is_hazardous'] else 'UCA_R' if origin == 'rule' else 'UCA_C'
            counts[prefix] += 1
            put('ucas', row['id'], controller_id=controller, control_action_id=action,
                sort_order=row['order_analysis'] or len(data['ucas']) + 1, code=f'{prefix}-{counts[prefix]}',
                origin=origin, is_hazardous=int(bool(row['is_hazardous'])), uca_type=UCA_TYPES[row['id_uca_type'] - 1],
                description=row['description'] or '', safety_constraint_override=None)
    conditions = set()
    for row in rows('saf_uca_context', False):
        uca = mapping('ucas', row['id_uca'])
        variable = mapping('process_variables', row['id_variable'])
        value = mapping('variable_values', row['id_value'])
        if uca and variable and value and value_owners[row['id_value']] == row['id_variable'] and (uca, variable) not in conditions:
            join('uca_context_conditions', uca_id=uca, variable_id=variable, value_id=value)
            conditions.add((uca, variable))
    for row in rows('saf_uca_hazard', False):
        join('uca_hazards', uca_id=mapping('ucas', row['id_uca']), hazard_id=mapping('hazards', row['id_hazard']))

    for row in rows('saf_loss_scenario_req'):
        uca = mapping('ucas', row['id_uca'])
        controller = mapping('components', row['id_controller'])
        if uca and controller:
            kind = component_rows.get(row['id_comp_cause'], {}).get('id_thing')
            fallback = {2: 'control_path', 4: 'inadequate_feedback', 5: 'controlled_process_factors',
                        7: 'inadequate_feedback', 10: 'controlled_process_factors'}.get(kind, 'unsafe_controller_behavior')
            if row['id_comp_src'] == row['id_controller'] and row['id_comp_dst'] != row['id_controller'] and kind in (1, 2, 3, 11):
                fallback = 'control_path'
            put('loss_scenario_requirements', row['id'], controller_id=controller, uca_id=uca,
                causal_component_id=mapping('components', row['id_comp_cause']),
                source_component_id=mapping('components', row['id_comp_src']),
                target_component_id=mapping('components', row['id_comp_dst']),
                code=f'R-{len(data["loss_scenario_requirements"]) + 1}', category=CATEGORY.get(row.get('classification'), fallback),
                priority=('high', 'medium', 'low')[(row.get('id_priority') or 1) - 1],
                cause=row['cause'] or '', recommendation=row['requirement'] or '', **meta(row))

    for row in rows('sec_stride_requirement'):
        link = mapping('component_links', row['id_link'])
        if not link:
            continue
        dfd_kind = DFD[row['id_dfd'] - 1]
        src, dst = endpoints[row['id_link']]
        locus = 'link' if dfd_kind == 'data_flow' else 'source' if row['id_component'] == src else 'target'
        put('stride_requirements', row['id'], link_id=link, locus=locus,
            component_id=None if locus == 'link' else mapping('components', src if locus == 'source' else dst),
            dfd_kind=dfd_kind, stride_category='STRIDE'[row['id_stride'] - 1],
            priority=('high', 'medium', 'low')[(row['id_priority'] or 1) - 1], code=f'R_Sec-{len(data["stride_requirements"]) + 1}',
            title=row['title'] or '', threat_description=row['description'] or '', recommendation=row['justification'] or '',
            controls_json=json.dumps([row['control']] if row['control'] else [], ensure_ascii=False), **meta(row))
    for row in rows('sec_stride_requirement_import', False):
        join('stride_requirement_imports', link_id=mapping('component_links', row['id_link']),
             stride_requirement_id=mapping('stride_requirements', row['id_req_imported']))
    for index, row in enumerate(rows('bus_requirement'), 1):
        if controller := mapping('components', row['id_component']):
            put('business_requirements', row['id'], controller_id=controller, code=f'R_Bus-{index}',
                requirement=row['requirement'] or '', **meta(row))
    for row in rows('pef_res_requirement'):
        if controller := mapping('components', row['id_component']):
            put('consolidated_resource_requirements', row['id'], controller_id=controller,
                resource_id=RESOURCES[row['id_resource'] - 1], code=f'RQ-{len(data["consolidated_resource_requirements"]) + 1}',
                requirement=row['requirement'] or '')

    columns = ('safety_requirement_id', 'stride_requirement_id', 'business_requirement_id')
    existing = {}
    for prefix, domain, table, column in zip(
        ('saf', 'sec', 'bus'), ('safety', 'security', 'business'),
        ('loss_scenario_requirements', 'stride_requirements', 'business_requirements'), columns
    ):
        for row in rows(f'pef_{prefix}_res_requirement'):
            requirement = mapping(table, row[f'id_{prefix}_requirement'])
            controller = mapping('components', row['id_component'])
            if requirement and controller:
                resource = RESOURCES[row['id_resource'] - 1]
                key = (controller, resource, requirement)
                if key in existing:
                    value = row['requirement'] or ''
                    previous = existing[key]['resource_requirement']
                    if value and value not in previous.split('\n'):
                        existing[key]['resource_requirement'] = '\n'.join(filter(None, (previous, value)))
                    continue
                refs = {name: requirement if name == column else None for name in columns}
                put('resource_requirement_allocations', f'{domain}-{row["id"]}', controller_id=controller,
                    resource_id=resource, domain=domain, resource_requirement=row['requirement'] or '', **refs)
                existing[key] = data['resource_requirement_allocations'][-1]

    result = dict(schemaVersion=1, appVersion='1.0.0', exportedAt=updated, tables=data,
                  project=dict(id=project_key, name=title or project['name'], description=project['description'] or '',
                               created_at=created, updated_at=updated))
    destination = BASE / 'static' / 'examples' / f'{slug}.stpa'
    destination.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{destination.name}: {sum(map(len, data.values()))} records')


if __name__ == '__main__':
    legacy = Path(sys.argv[1]).resolve()
    convert(legacy, 'Ontology_DB.db', 6, 'insulin-pump-smartphone')
    convert(legacy, 'Ontology_DB.db', 9, 'small-satellite-system')
    convert(legacy, 'Ontology_DB.db', 7, 'drone-landing-system')
    convert(legacy, 'Ontology_DB_ventilator.db', 9, 'medical-ventilator', 'Medical Ventilator')
