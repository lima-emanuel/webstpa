PRAGMA foreign_keys = ON;

-- ==========================================
-- 1. CORE WORKSPACE
-- ==========================================
CREATE TABLE projects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE TABLE project_goals (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- G-1, G-2...
    description TEXT NOT NULL
);

CREATE TABLE project_assumptions (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- A-1, A-2...
    description TEXT NOT NULL
);

CREATE TABLE project_attachments (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    slot_order  INTEGER NOT NULL DEFAULT 1,
    filename    TEXT NOT NULL,
    mime_type   TEXT NOT NULL,
    data        BLOB NOT NULL,
    created_at  TEXT NOT NULL
);

-- ==========================================
-- 2. STPA STEP 1: PURPOSE OF ANALYSIS
-- ==========================================
CREATE TABLE losses (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- L-1, L-2...
    description TEXT NOT NULL
);

CREATE TABLE hazards (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- H-1, H-2...
    description TEXT NOT NULL
);

CREATE TABLE hazard_losses (
    hazard_id   TEXT NOT NULL REFERENCES hazards(id) ON DELETE CASCADE,
    loss_id     TEXT NOT NULL REFERENCES losses(id) ON DELETE CASCADE,
    PRIMARY KEY (hazard_id, loss_id)
);

CREATE TABLE safety_constraints (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- SSC-1, SSC-2...
    description TEXT NOT NULL
);

CREATE TABLE safety_constraint_hazards (
    constraint_id TEXT NOT NULL REFERENCES safety_constraints(id) ON DELETE CASCADE,
    hazard_id     TEXT NOT NULL REFERENCES hazards(id) ON DELETE CASCADE,
    PRIMARY KEY (constraint_id, hazard_id)
);

-- ==========================================
-- 3. STPA STEP 2: CONTROL STRUCTURE & DFD MAPPING
-- ==========================================
CREATE TABLE components (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_id   TEXT REFERENCES components(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN (
                    'controller', 'controlled_process', 'actuator', 'sensor', 'external_system',
                    'algorithm', 'process_model', 'input', 'output', 'environmental_disturbance'
                )),
    is_human    INTEGER NOT NULL DEFAULT 0 CHECK (is_human IN (0, 1)),
    is_external INTEGER NOT NULL DEFAULT 0 CHECK (is_external IN (0, 1)),
    dfd_kind    TEXT CHECK (dfd_kind IN ('external_entity', 'process', 'data_store')),
    description TEXT NOT NULL DEFAULT '',
    ui_json     TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE component_links (
    id                TEXT PRIMARY KEY,
    project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    source_id         TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    target_id         TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    is_trust_boundary INTEGER NOT NULL DEFAULT 0 CHECK (is_trust_boundary IN (0, 1)),
    dfd_kind          TEXT NOT NULL DEFAULT 'data_flow' CHECK (dfd_kind IN ('data_flow')),
    label             TEXT NOT NULL DEFAULT '',
    ui_json           TEXT NOT NULL DEFAULT '{}',
    UNIQUE (project_id, source_id, target_id)
);

CREATE TABLE responsibilities (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    sort_order    INTEGER NOT NULL,
    code          TEXT NOT NULL, -- R-1, R-2...
    description   TEXT NOT NULL
);

CREATE TABLE responsibility_constraints (
    responsibility_id TEXT NOT NULL REFERENCES responsibilities(id) ON DELETE CASCADE,
    constraint_id     TEXT NOT NULL REFERENCES safety_constraints(id) ON DELETE CASCADE,
    PRIMARY KEY (responsibility_id, constraint_id)
);

CREATE TABLE control_actions (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    description   TEXT NOT NULL DEFAULT ''
);

CREATE TABLE link_control_actions (
    link_id           TEXT NOT NULL REFERENCES component_links(id) ON DELETE CASCADE,
    control_action_id TEXT NOT NULL REFERENCES control_actions(id) ON DELETE CASCADE,
    PRIMARY KEY (link_id, control_action_id)
);

CREATE TABLE process_variables (
    id           TEXT PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    component_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    name         TEXT NOT NULL
);

CREATE TABLE variable_values (
    id          TEXT PRIMARY KEY,
    variable_id TEXT NOT NULL REFERENCES process_variables(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    value       TEXT NOT NULL
);

CREATE TABLE link_variables (
    link_id     TEXT NOT NULL REFERENCES component_links(id) ON DELETE CASCADE,
    variable_id TEXT NOT NULL REFERENCES process_variables(id) ON DELETE CASCADE,
    PRIMARY KEY (link_id, variable_id)
);

-- ==========================================
-- 4. STPA STEP 3: UNSAFE CONTROL ACTIONS (UCAs)
-- ==========================================
CREATE TABLE ucas (
    id                         TEXT PRIMARY KEY,
    project_id                 TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id              TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    control_action_id          TEXT NOT NULL REFERENCES control_actions(id) ON DELETE CASCADE,
    sort_order                 INTEGER NOT NULL DEFAULT 0,
    code                       TEXT NOT NULL, -- UCA_R-n, UCA_C-n, or NH-n
    origin                     TEXT NOT NULL CHECK (origin IN ('rule', 'cell')),
    is_hazardous               INTEGER NOT NULL DEFAULT 1 CHECK (is_hazardous IN (0, 1)),
    uca_type                   TEXT NOT NULL CHECK (uca_type IN (
                                   'not_provided', 'provided', 'provided_too_early', 'provided_too_late',
                                   'provided_in_wrong_order', 'stopped_too_soon', 'applied_too_long'
                               )),
    description                TEXT NOT NULL DEFAULT '',
    safety_constraint_override TEXT
);

CREATE TABLE uca_context_conditions (
    uca_id      TEXT NOT NULL REFERENCES ucas(id) ON DELETE CASCADE,
    variable_id TEXT NOT NULL REFERENCES process_variables(id) ON DELETE CASCADE,
    value_id    TEXT NOT NULL REFERENCES variable_values(id) ON DELETE CASCADE,
    PRIMARY KEY (uca_id, variable_id)
);

CREATE TABLE uca_hazards (
    uca_id      TEXT NOT NULL REFERENCES ucas(id) ON DELETE CASCADE,
    hazard_id   TEXT NOT NULL REFERENCES hazards(id) ON DELETE CASCADE,
    PRIMARY KEY (uca_id, hazard_id)
);

-- ==========================================
-- 5. STPA STEP 4: LOSS SCENARIOS & SAFETY RECOMMENDATIONS
-- ==========================================
CREATE TABLE loss_scenario_requirements (
    id                  TEXT PRIMARY KEY,
    project_id          TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id       TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    uca_id              TEXT NOT NULL REFERENCES ucas(id) ON DELETE CASCADE,
    causal_component_id TEXT REFERENCES components(id) ON DELETE SET NULL,
    source_component_id TEXT REFERENCES components(id) ON DELETE SET NULL,
    target_component_id TEXT REFERENCES components(id) ON DELETE SET NULL,
    code                TEXT NOT NULL,
    category            TEXT NOT NULL CHECK (category IN (
                            'unsafe_controller_behavior',
                            'inadequate_feedback',
                            'control_path',
                            'controlled_process_factors'
                        )),
    priority            TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('high', 'medium', 'low')),
    cause               TEXT NOT NULL,
    recommendation      TEXT NOT NULL,
    mechanism           TEXT NOT NULL DEFAULT '',
    performance_req     TEXT NOT NULL DEFAULT ''
);

-- ==========================================
-- 6. STRIDE SECURITY ANALYSIS
-- ==========================================
CREATE TABLE stride_requirements (
    id                 TEXT PRIMARY KEY,
    project_id         TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    link_id            TEXT NOT NULL REFERENCES component_links(id) ON DELETE CASCADE,
    locus              TEXT NOT NULL CHECK (locus IN ('source', 'link', 'target')),
    component_id       TEXT REFERENCES components(id) ON DELETE CASCADE,
    dfd_kind           TEXT NOT NULL CHECK (dfd_kind IN ('external_entity', 'data_flow', 'data_store', 'process')),
    stride_category    TEXT NOT NULL CHECK (stride_category IN ('S', 'T', 'R', 'I', 'D', 'E')),
    priority           TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('high', 'medium', 'low')),
    code               TEXT NOT NULL,
    title              TEXT NOT NULL,
    threat_description TEXT NOT NULL,
    recommendation     TEXT NOT NULL,
    mechanism          TEXT NOT NULL DEFAULT '',
    controls_json      TEXT NOT NULL DEFAULT '[]',
    performance_req    TEXT NOT NULL DEFAULT ''
);

CREATE TABLE stride_requirement_imports (
    link_id               TEXT NOT NULL REFERENCES component_links(id) ON DELETE CASCADE,
    stride_requirement_id TEXT NOT NULL REFERENCES stride_requirements(id) ON DELETE CASCADE,
    PRIMARY KEY (link_id, stride_requirement_id)
);

-- ==========================================
-- 7. BUSINESS, PERFORMANCE RESOURCES & CONFLICTS / REINFORCEMENTS
-- ==========================================
CREATE TABLE business_requirements (
    id              TEXT PRIMARY KEY,
    project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id   TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    code            TEXT NOT NULL,
    requirement     TEXT NOT NULL,
    mechanism       TEXT NOT NULL DEFAULT '',
    performance_req TEXT NOT NULL DEFAULT ''
);

CREATE TABLE performance_resources (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    sort_order INTEGER NOT NULL
);

INSERT INTO performance_resources (id, name, sort_order) VALUES
    ('application',      'Application',      1),
    ('interface_io',     'Interface I/O',    2),
    ('memory',           'Memory',           3),
    ('operating_system', 'Operating system', 4),
    ('physical_link',    'Physical link',    5),
    ('processor',        'Processor',        6),
    ('storage',          'Storage',          7);

CREATE TABLE resource_requirement_allocations (
    id                      TEXT PRIMARY KEY,
    project_id              TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id           TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    resource_id             TEXT NOT NULL REFERENCES performance_resources(id),
    domain                  TEXT NOT NULL CHECK (domain IN ('safety', 'security', 'business')),
    safety_requirement_id   TEXT REFERENCES loss_scenario_requirements(id) ON DELETE CASCADE,
    stride_requirement_id   TEXT REFERENCES stride_requirements(id) ON DELETE CASCADE,
    business_requirement_id TEXT REFERENCES business_requirements(id) ON DELETE CASCADE,
    resource_requirement    TEXT NOT NULL,
    CHECK (
        (domain = 'safety'   AND safety_requirement_id IS NOT NULL AND stride_requirement_id IS NULL AND business_requirement_id IS NULL) OR
        (domain = 'security' AND stride_requirement_id IS NOT NULL AND safety_requirement_id IS NULL AND business_requirement_id IS NULL) OR
        (domain = 'business' AND business_requirement_id IS NOT NULL AND safety_requirement_id IS NULL AND stride_requirement_id IS NULL)
    )
);

CREATE TABLE consolidated_resource_requirements (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    resource_id   TEXT NOT NULL REFERENCES performance_resources(id),
    code          TEXT NOT NULL, -- RQ-1, RQ-2...
    requirement   TEXT NOT NULL
);

CREATE TABLE requirement_interactions (
    id               TEXT PRIMARY KEY,
    project_id       TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id    TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    resource_id      TEXT REFERENCES performance_resources(id),
    kind             TEXT NOT NULL CHECK (kind IN ('conflict', 'reinforcement')),
    severity         TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    req_a_domain     TEXT NOT NULL CHECK (req_a_domain IN ('safety', 'security', 'business', 'consolidated_resource')),
    req_a_id         TEXT NOT NULL,
    req_b_domain     TEXT NOT NULL CHECK (req_b_domain IN ('safety', 'security', 'business', 'consolidated_resource')),
    req_b_id         TEXT NOT NULL,
    rationale        TEXT NOT NULL DEFAULT '',
    resolution_notes TEXT NOT NULL DEFAULT ''
);

-- Unified read-only view for global requirement search, traceability & interaction pickers
CREATE VIEW unified_requirements_view AS
SELECT id, project_id, NULL AS controller_id, 'safety_constraint' AS domain, code, 'high' AS priority,
       description AS requirement_text, '' AS mechanism, '' AS performance_req
  FROM safety_constraints
UNION ALL
SELECT id, project_id, controller_id, 'safety' AS domain, code, priority,
       recommendation AS requirement_text, mechanism, performance_req
  FROM loss_scenario_requirements
UNION ALL
SELECT sr.id, sr.project_id,
       CASE WHEN c_src.kind = 'controller' THEN c_src.id
            WHEN c_dst.kind = 'controller' THEN c_dst.id
            ELSE sr.component_id END AS controller_id,
       'security' AS domain, sr.code, sr.priority,
       sr.recommendation AS requirement_text, sr.mechanism, sr.performance_req
  FROM stride_requirements sr
  JOIN component_links cl ON cl.id = sr.link_id
  JOIN components c_src ON c_src.id = cl.source_id
  JOIN components c_dst ON c_dst.id = cl.target_id
UNION ALL
SELECT id, project_id, controller_id, 'business' AS domain, code, 'medium' AS priority,
       requirement AS requirement_text, mechanism, performance_req
  FROM business_requirements
UNION ALL
SELECT id, project_id, controller_id, 'consolidated_resource' AS domain, code, 'high' AS priority,
       requirement AS requirement_text, '' AS mechanism, '' AS performance_req
  FROM consolidated_resource_requirements;

-- Performance indexes for traceability & resource conflict queries
CREATE INDEX idx_hazards_project ON hazards(project_id);
CREATE INDEX idx_components_project_kind ON components(project_id, kind);
CREATE INDEX idx_links_project ON component_links(project_id);
CREATE INDEX idx_ucas_action ON ucas(control_action_id);
CREATE INDEX idx_loss_req_uca ON loss_scenario_requirements(uca_id);
CREATE INDEX idx_stride_req_link ON stride_requirements(link_id);
CREATE INDEX idx_res_alloc_ctrl_res ON resource_requirement_allocations(controller_id, resource_id);
CREATE INDEX idx_interactions_project ON requirement_interactions(project_id, controller_id, resource_id);

CREATE UNIQUE INDEX idx_attachment_slot ON project_attachments(project_id, slot_order);
CREATE UNIQUE INDEX idx_resource_allocation ON resource_requirement_allocations(
    controller_id, resource_id, coalesce(safety_requirement_id, stride_requirement_id, business_requirement_id)
);

CREATE TRIGGER validate_interaction_insert BEFORE INSERT ON requirement_interactions
WHEN NEW.req_a_id = NEW.req_b_id
  OR NOT EXISTS (SELECT 1 FROM unified_requirements_view
      WHERE id = NEW.req_a_id AND project_id = NEW.project_id AND domain = NEW.req_a_domain)
  OR NOT EXISTS (SELECT 1 FROM unified_requirements_view
      WHERE id = NEW.req_b_id AND project_id = NEW.project_id AND domain = NEW.req_b_domain)
BEGIN
    SELECT raise(ABORT, 'Invalid requirement interaction');
END;

CREATE TRIGGER validate_interaction_update BEFORE UPDATE ON requirement_interactions
WHEN NEW.req_a_id = NEW.req_b_id
  OR NOT EXISTS (SELECT 1 FROM unified_requirements_view
      WHERE id = NEW.req_a_id AND project_id = NEW.project_id AND domain = NEW.req_a_domain)
  OR NOT EXISTS (SELECT 1 FROM unified_requirements_view
      WHERE id = NEW.req_b_id AND project_id = NEW.project_id AND domain = NEW.req_b_domain)
BEGIN
    SELECT raise(ABORT, 'Invalid requirement interaction');
END;

CREATE TRIGGER delete_safety_interactions AFTER DELETE ON loss_scenario_requirements
BEGIN
    DELETE FROM requirement_interactions WHERE project_id = OLD.project_id AND
      ((req_a_domain = 'safety' AND req_a_id = OLD.id) OR (req_b_domain = 'safety' AND req_b_id = OLD.id));
END;

CREATE TRIGGER delete_security_interactions AFTER DELETE ON stride_requirements
BEGIN
    DELETE FROM requirement_interactions WHERE project_id = OLD.project_id AND
      ((req_a_domain = 'security' AND req_a_id = OLD.id) OR (req_b_domain = 'security' AND req_b_id = OLD.id));
END;

CREATE TRIGGER delete_business_interactions AFTER DELETE ON business_requirements
BEGIN
    DELETE FROM requirement_interactions WHERE project_id = OLD.project_id AND
      ((req_a_domain = 'business' AND req_a_id = OLD.id) OR (req_b_domain = 'business' AND req_b_id = OLD.id));
END;

CREATE TRIGGER delete_consolidated_resource_interactions AFTER DELETE ON consolidated_resource_requirements
BEGIN
    DELETE FROM requirement_interactions WHERE project_id = OLD.project_id AND
      ((req_a_domain = 'consolidated_resource' AND req_a_id = OLD.id) OR (req_b_domain = 'consolidated_resource' AND req_b_id = OLD.id));
END;

-- Deleting a value or variable must not turn a scoped rule into a wildcard.
CREATE TRIGGER delete_variable_marks BEFORE DELETE ON process_variables
BEGIN
    DELETE FROM ucas WHERE id IN (
        SELECT uca_id FROM uca_context_conditions WHERE variable_id = OLD.id
    );
END;

CREATE TRIGGER delete_value_marks BEFORE DELETE ON variable_values
BEGIN
    DELETE FROM ucas WHERE id IN (
        SELECT uca_id FROM uca_context_conditions WHERE value_id = OLD.id
    );
END;
