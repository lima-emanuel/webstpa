import { keys, relations, requirementTables, rowKey, tables, type RecordRow, type Row, type Table, type Tables } from './stpa-schema';

export function nextNumber(rows: { code: string }[], prefix: string) {
  return rows.reduce((max, row) => {
    if (!row.code.startsWith(`${prefix}-`)) return max;
    return Math.max(max, Number(row.code.slice(prefix.length + 1)) || 0);
  }, 0) + 1;
}
export function upsert<T extends Table>(data: Tables, table: T, row: Row<T>) {
  const rows = data[table] as Row<T>[];
  const key = rowKey(table, row as RecordRow);
  const index = rows.findIndex((item) => rowKey(table, item as RecordRow) === key);
  if (index < 0) rows.push(row);
  else rows[index] = row;
}
export function remove<T extends Table>(data: Tables, table: T, row: Row<T>) {
  const record = row as RecordRow;
  const identity = rowKey(table, record);
  if (table === 'process_variables' || table === 'variable_values') {
    const field = table === 'process_variables' ? 'variable_id' : 'value_id';
    const affected = new Set(data.uca_context_conditions.filter((item) => item[field] === record.id).map((item) => item.uca_id));
    // Removing a predicate must not silently broaden a hazardous rule.
    for (const mark of data.ucas.filter((item) => affected.has(item.id))) remove(data, 'ucas', mark);
  }
  (data[table] as RecordRow[]) = (data[table] as RecordRow[]).filter((item) => rowKey(table, item) !== identity);
  if (keys(table)[0] !== 'id') return;
  for (const child of tables) {
    const columns = Object.entries(relations[child] ?? {}).filter(([, target]) => target === table).map(([column]) => column);
    if (!columns.length) continue;
    for (const item of data[child] as RecordRow[]) {
      let cascade = false;
      for (const column of columns) {
        if (item[column] !== record.id) continue;
        if (child === 'loss_scenario_requirements' && ['causal_component_id', 'source_component_id', 'target_component_id'].includes(column)) {
          item[column] = null;
        } else {
          cascade = true;
        }
      }
      if (cascade) remove(data, child, item as Row<Table>);
    }
  }
  const domain = Object.entries(requirementTables).find(([, target]) => target === table)?.[0];
  if (domain) {
    data.requirement_interactions = data.requirement_interactions.filter((item) =>
      !(item.req_a_domain === domain && item.req_a_id === record.id) &&
      !(item.req_b_domain === domain && item.req_b_id === record.id));
  }
}
