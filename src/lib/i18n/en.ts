import type { Messages } from './types';

const maintenance = (subject: string) => `Verify ${subject} remains reliable and schedule periodic maintenance.`;
const review = (subject: string) => `Review and test ${subject} after a change to the system.`;

export const en: Messages = {
  errors: {
    row: (number) => `row ${number}`,
    project: "Project",
    slotUsed: (slot) => `Diagram attachment slot ${slot} is used more than once`,
    invalidType: (expected, received) => `Invalid input: expected ${expected}, received ${received}`,
    invalidValue: (value) => `Invalid input: expected ${value}`,
    invalidOption: (options) => `Invalid option: expected one of ${options}`,
    tooBig: (limit) => `Value exceeds the maximum of ${limit}`,
    tooSmall: (limit) => `Value is below the minimum of ${limit}`,
    unrecognized: (keys) => `Unrecognized fields: ${keys}`
  },
  workspace: {
    copySuffix: " (copy)",
    saved: "Project file saved.",
    copied: "Project imported as a copy.",
    opened: "Project opened.",
    restored: "Workspace restored.",
    projectFile: "WebSTPA project",
    backupFile: "WebSTPA workspace",
    backupFilename: "webstpa-workspace.sqlite",
    restorePending: "Wait for the workspace restore to finish.",
    openFirst: "Open a project first.",
    notFound: "Project not found.",
    filePending: "Wait for the current file operation to finish.",
    editPending: "The latest edit is still being saved locally. Try again in a moment.",
    wrongExtension: "Choose a .stpa project file.",
    fileTooLarge: "The project file exceeds 32 MiB.",
    invalidJson: "This project file does not contain valid JSON. Choose an intact .stpa file.",
    exportTooLarge: "This project exceeds the .stpa limit. Use a workspace backup instead.",
    noWritePermission: "Write permission was not granted. Use Save As to choose another file."
  },
  enums: {
    ucaType: {
      provided_in_wrong_order: 'Provided in wrong order', provided_too_early: 'Provided too early',
      provided_too_late: 'Provided too late', not_provided: 'Not provided', provided: 'Provided',
      applied_too_long: 'Applied too long', stopped_too_soon: 'Stopped too soon'
    },
    componentKind: {
      controller: 'Controller', controlled_process: 'Controlled process', actuator: 'Actuator', sensor: 'Sensor',
      external_system: 'External system', algorithm: 'Algorithm', process_model: 'Process model',
      input: 'Input', output: 'Output', environmental_disturbance: 'Environmental disturbance'
    },
    dfdKind: { external_entity: 'External entity', process: 'Process', data_store: 'Data store', data_flow: 'Data flow' },
    scenarioCategory: {
      unsafe_controller_behavior: 'Unsafe controller behavior', inadequate_feedback: 'Inadequate feedback',
      control_path: 'Control path', controlled_process_factors: 'Controlled process factors'
    },
    priority: { high: 'High', medium: 'Medium', low: 'Low' },
    resource: {
      application: 'Application', interface_io: 'Interface I/O', memory: 'Memory', operating_system: 'Operating system',
      physical_link: 'Physical link', processor: 'Processor', storage: 'Storage'
    },
    domain: { safety: 'Safety', security: 'Security', business: 'Business' },
    requirementDomain: { safety: 'Safety', security: 'Security', business: 'Business', consolidated_resource: 'Consolidated' },
    interactionKind: { conflict: 'Conflict', reinforcement: 'Reinforcement' },
    severity: { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' },
    linkKind: { signal: 'Signal', physical: 'Physical', empty: 'Empty' },
    locus: { source: 'Source', link: 'Link', target: 'Target' },
    strideCategory: {
      S: 'Spoofing', T: 'Tampering', R: 'Repudiation', I: 'Information disclosure',
      D: 'Denial of service', E: 'Elevation of privilege'
    },
    origin: { rule: 'Rule', cell: 'Cell' }
  },
  domain: {
    uca: {
      unsafe: {
        not_provided: (action) => `does not provide ${action}`,
        provided: (action) => `provides ${action}`,
        provided_too_early: (action) => `provides ${action} too early`,
        provided_too_late: (action) => `provides ${action} too late`,
        provided_in_wrong_order: (action) => `provides ${action} in the wrong order`,
        applied_too_long: (action) => `applies ${action} too long`,
        stopped_too_soon: (action) => `stops ${action} too soon`
      },
      constraint: {
        not_provided: (action) => `shall provide ${action}`,
        provided: (action) => `shall not provide ${action}`,
        provided_too_early: (action) => `shall not provide too early ${action}`,
        provided_too_late: (action) => `shall not provide too late ${action}`,
        provided_in_wrong_order: (action) => `shall not provide in wrong order ${action}`,
        applied_too_long: (action) => `shall not provide too long ${action}`,
        stopped_too_soon: (action) => `shall not stop too soon ${action}`
      },
      anyContext: 'in any context',
      when: (conditions) => `when ${conditions}`,
      condition: (variable, value) => `${variable} is ${value}`,
      variable: 'Variable', unknown: 'unknown', controller: 'Controller', action: 'the action'
    },
    scenarios: {
      patterns: {
        Algorithm: [
          ['incorrect', (s) => `${s} computes an incorrect action.`, review],
          ['ineffective', (s) => `${s} is ineffective after changes to the controlled process.`, review],
          ['updated', (s) => `${s} was updated incorrectly.`, review]
        ],
        Process_model: [
          ['wrong', (s) => `${s} does not represent the current state of the controlled process.`,
            (s) => `Verify ${s} against observed process state and keep it current.`]
        ],
        Controller: [
          ['failure', (s) => `${s} fails to send a control action or receive feedback.`, review]
        ],
        Sensor: [
          ['delayed', (s) => `${s} reports the state too late.`, (s) => `Set and verify the maximum feedback delay for ${s}.`],
          ['wrong', (s) => `${s} reports the wrong process state.`, (s) => `Verify accuracy and calibration of ${s}.`],
          ['missing', (s) => `${s} does not report the process state.`, (s) => `Detect missing feedback from ${s} and define a safe response.`],
          ['failure', (s) => `${s} fails to perform its monitoring function.`, maintenance]
        ],
        Feedback_of_CP: [
          ['inadequate', (s) => `Feedback from ${s} is insufficient to establish the process state.`,
            (s) => `Identify and verify the feedback needed from ${s} to establish the process state.`],
          ['missing', (s) => `Feedback from ${s} is missing.`, (s) => `Detect loss of feedback from ${s} and define a safe response.`],
          ['delayed', (s) => `Feedback from ${s} arrives too late.`, (s) => `Verify feedback from ${s} meets its deadline.`]
        ],
        Feedback_of_controller: [
          ['delayed', (s) => `Feedback from ${s} is delayed.`, (s) => `Verify feedback from ${s} meets its deadline.`],
          ['missing', (s) => `Feedback from ${s} is missing.`, (s) => `Detect and safely handle missing feedback from ${s}.`]
        ],
        'External-information-received': [
          ['wrong', (s) => `Incorrect external information arrives from ${s}.`, (s) => `Validate external information from ${s} before use.`],
          ['missing', (s) => `External information expected from ${s} does not arrive.`,
            (s) => `Detect missing information from ${s} and define a safe response.`]
        ],
        Actuator: [
          ['delayed', (s) => `${s} enforces the issued action too late.`, maintenance],
          ['executed', (s) => `${s} performs an action that was not issued.`, maintenance],
          ['not-executed', (s) => `${s} receives or is expected to receive the action but does not enforce it.`, maintenance],
          ['failure', (s) => `${s} fails to perform its function.`, review]
        ],
        Control_action_actuator: [
          ['missing', (s) => `The issued action is missing at ${s}.`, (s) => `Verify that control actions arrive at ${s}; detect an absent action.`],
          ['inappropriate', (s) => `An inappropriate action reaches ${s}.`,
            (s) => `Verify action applicability against the process state before sending it to ${s}.`]
        ],
        Control_action_CP: [
          ['missing', (s) => `An expected direct control action is missing at ${s}.`,
            (s) => `Detect missing direct control actions at ${s}.`],
          ['inappropriate', (s) => `An action sent directly to ${s} is inappropriate for its state.`,
            (s) => `Verify the action against the current state of ${s}.`]
        ],
        Control_action_HLC_CP: [
          ['conflicting', (s) => `Higher- and lower-level controllers issue conflicting actions to ${s}.`,
            (s) => `Resolve controller precedence for conflicting commands to ${s}.`]
        ],
        Control_action_HLC_controller: [
          ['inappropriate', (s) => `An action sent to subordinate controller ${s} is inappropriate.`,
            (s) => `Validate supervisory actions against the operating context of ${s}.`],
          ['missing', (s) => `An expected supervisory action is missing at ${s}.`,
            (s) => `Detect missing supervisory actions at ${s}.`],
          ['conflicting', (s) => `Supervisory actions at ${s} conflict with other control actions.`,
            (s) => `Specify how ${s} identifies and resolves conflicting control actions.`]
        ],
        Environmental_disturbances: [
          ['unidentified-disturbance', (s) => `An unidentified environmental disturbance affects ${s}.`,
            (s) => `Identify disturbances affecting ${s} and verify that the process remains within its operating limits.`]
        ],
        Input: [
          ['missing', (s) => `A required input to ${s} is missing.`, (s) => `Detect missing inputs to ${s} and define a safe response.`],
          ['wrong', (s) => `${s} receives incorrect input.`, (s) => `Validate the inputs to ${s} before they affect the process.`]
        ]
      },
      feedback: (signals) => ` Feedback: ${signals}.`,
      action: (name) => ` Control action: ${name}.`
    },
    sanity: {
      noIncoming: (name) => `${name}: no incoming link.`,
      noOutgoing: (name) => `${name}: no outgoing link.`,
      noAction: (name) => `${name}: no control action defined.`,
      noFeedback: (name) => `${name}: no feedback variable on an incoming link.`,
      twoValues: (name, variable) => `${name} / ${variable}: needs at least two discrete values.`,
      unlinkedResponsibility: (name, code) => `${name} / ${code}: not linked to a system safety constraint.`,
      noSignals: (link) => `${link}: no control actions or variables assigned.`,
      unspecified: 'Unspecified',
      childSuffix: {
        algorithm: 'Algorithm/Logic', process_model: 'Process Model', input: 'Input',
        output: 'Output', environmental_disturbance: 'Environmental Disturbances',
        controller: 'controller', controlled_process: 'controlled process', actuator: 'actuator',
        sensor: 'sensor', external_system: 'external system'
      }
    },
    stride: {
      controls: {
        S: ['Authentication', 'Protect secrets', 'Authenticated channel'],
        T: ['Authenticated encryption', 'Digital signatures', 'Integrity checks', 'Input validation', 'Tamper-resistant protocols'],
        R: ['Audit trail', 'Digital signatures', 'Protected logs', 'Receipt confirmation', 'Timestamps'],
        I: ['Authorization', 'Encryption', 'Privacy protections', 'Secret management'],
        D: ['Authentication', 'Authorization', 'Filtering', 'Rate limiting', 'Replication', 'Throttling'],
        E: ['Restrict inputs', 'Role-based access control', 'Least privilege', 'Source authentication', 'Strong credentials']
      },
      exposure: {
        S: (subject, other) => `An unverified identity can be mistaken for ${subject}, granting unauthorized trust at ${other}.`,
        T: (subject, _, signal) => `${subject} may accept or produce unauthorized changes to ${signal}.`,
        R: (subject, _, signal) => `${subject} may dispute its participation in an exchange of ${signal} without an auditable record.`,
        I: (subject, _, signal) => `${signal} associated with ${subject} may be disclosed to an unauthorized party.`,
        D: (subject, _, signal) => `An interruption at ${subject} could make ${signal} unavailable when required.`,
        E: (subject, other) => `Insufficient privilege separation at ${subject} could allow unauthorized operations affecting ${other}.`
      },
      direction: { source: 'for data sent', target: 'for data received', link: 'for data in transit' },
      flow: (route) => `The ${route} data flow`,
      description: (exposure, signal, direction) => `${exposure} Context: ${signal} (${direction}).`,
      recommendation: (subject, controls, direction) => `${subject} shall have ${controls.join(' or ')} ${direction}.`,
      shared: (names, owned) => `This requirement is shared. ${owned ? 'Edits and deletion' : 'Edits'} will also affect: ${names}.`
    }
  }
};
