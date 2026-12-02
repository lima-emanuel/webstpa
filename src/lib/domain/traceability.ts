import type { Tables } from './stpa-schema';

export function traceability(data: Tables) {
  type Trail = {
    loss: string; hazard: string; constraint: string; responsibility: string; uca: string;
    scenario: string; recommendation: string;
  };
  const rows: Trail[] = [];
  const empty: Trail = { loss: '', hazard: '', constraint: '', responsibility: '', uca: '', scenario: '', recommendation: '' };
  const used = new Set<string>();
  const table = <T extends 'losses' | 'hazards' | 'safety_constraints' | 'responsibilities' | 'ucas' | 'loss_scenario_requirements'>(name: T) =>
    new Map(data[name].map((row) => [row.id, row]));
  const losses = table('losses');
  const hazards = table('hazards');
  const constraints = table('safety_constraints');
  const responsibilities = table('responsibilities');
  const ucas = table('ucas');
  const scenarios = table('loss_scenario_requirements');
  function append(trail: Trail) {
    rows.push(trail);
  }
  function fromUca(id: string, trail: Trail) {
    const uca = ucas.get(id);
    if (!uca?.is_hazardous) return;
    used.add(id);
    const next = { ...trail, uca: uca.code };
    const associated = data.loss_scenario_requirements.filter((row) => row.uca_id === id);
    if (!associated.length) append(next);
    for (const row of associated) {
      used.add(row.id);
      append({ ...next, scenario: row.code, recommendation: row.recommendation });
    }
  }
  function fromConstraint(id: string, hazardId: string, trail: Trail) {
    used.add(id);
    const next = { ...trail, constraint: constraints.get(id)?.code ?? '' };
    const associated = data.responsibility_constraints.filter((row) => row.constraint_id === id);
    if (!associated.length) append(next);
    for (const link of associated) {
      const responsibility = responsibilities.get(link.responsibility_id);
      if (!responsibility) continue;
      used.add(responsibility.id);
      const coverage = { ...next, responsibility: responsibility.code };
      const matches = data.uca_hazards.filter((row) => row.hazard_id === hazardId &&
        ucas.get(row.uca_id)?.controller_id === responsibility.controller_id && ucas.get(row.uca_id)?.is_hazardous);
      if (!matches.length) append(coverage);
      for (const row of matches) fromUca(row.uca_id, coverage);
    }
  }
  for (const hazard of hazards.values()) {
    used.add(hazard.id);
    const associatedLosses = data.hazard_losses.filter((row) => row.hazard_id === hazard.id);
    const associatedConstraints = data.safety_constraint_hazards.filter((row) => row.hazard_id === hazard.id);
    for (const lossId of associatedLosses.length ? associatedLosses.map((row) => row.loss_id) : ['']) {
      used.add(lossId);
      const next = { ...empty, loss: losses.get(lossId)?.code ?? '', hazard: hazard.code };
      if (!associatedConstraints.length) append(next);
      for (const row of associatedConstraints) fromConstraint(row.constraint_id, hazard.id, next);
    }
  }
  for (const row of losses.values()) if (!used.has(row.id)) append({ ...empty, loss: row.code });
  for (const row of constraints.values()) if (!used.has(row.id)) fromConstraint(row.id, '', empty);
  for (const row of responsibilities.values()) if (!used.has(row.id)) append({ ...empty, responsibility: row.code });
  for (const row of ucas.values()) if (!used.has(row.id) && row.is_hazardous) {
    const associations = data.uca_hazards.filter((link) => link.uca_id === row.id);
    for (const hazard of associations.length ? associations : [{ hazard_id: '' }]) {
      fromUca(row.id, { ...empty, hazard: hazards.get(hazard.hazard_id)?.code ?? '' });
    }
  }
  for (const row of scenarios.values()) if (!used.has(row.id)) append({ ...empty, scenario: row.code, recommendation: row.recommendation });
  return rows;
}
