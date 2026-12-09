import type { Row } from '../domain/stpa-schema';

export type Locale = 'en' | 'pt-BR';

type Labels<Key extends PropertyKey> = Record<Key, string>;
type ComponentKind = Row<'components'>['kind'];
type UcaType = Row<'ucas'>['uca_type'];
type ThreatCategory = Row<'stride_requirements'>['stride_category'];
type Locus = Row<'stride_requirements'>['locus'];
type Text = (subject: string) => string;
type Variant = [id: string, cause: Text, recommendation: Text];

export interface EnumMessages {
  ucaType: Labels<UcaType>;
  componentKind: Labels<ComponentKind>;
  dfdKind: Labels<Row<'stride_requirements'>['dfd_kind']>;
  scenarioCategory: Labels<Row<'loss_scenario_requirements'>['category']>;
  priority: Labels<Row<'loss_scenario_requirements'>['priority']>;
  resource: Labels<Row<'resource_requirement_allocations'>['resource_id']>;
  domain: Labels<Row<'resource_requirement_allocations'>['domain']>;
  requirementDomain: Labels<Row<'requirement_interactions'>['req_a_domain']>;
  interactionKind: Labels<Row<'requirement_interactions'>['kind']>;
  severity: Labels<Row<'requirement_interactions'>['severity']>;
  linkKind: Labels<'signal' | 'physical' | 'empty'>;
  locus: Labels<Locus>;
  strideCategory: Labels<ThreatCategory>;
  origin: Labels<Row<'ucas'>['origin']>;
}

export interface DomainMessages {
  uca: {
    unsafe: Record<UcaType, Text>;
    constraint: Record<UcaType, Text>;
    anyContext: string;
    when: Text;
    condition: (variable: string, value: string) => string;
    variable: string;
    unknown: string;
    controller: string;
    action: string;
  };
  scenarios: {
    patterns: Record<
      'Algorithm' | 'Process_model' | 'Controller' | 'Sensor' | 'Feedback_of_CP' | 'Feedback_of_controller' |
      'External-information-received' | 'Actuator' | 'Control_action_actuator' | 'Control_action_CP' |
      'Control_action_HLC_CP' | 'Control_action_HLC_controller' | 'Environmental_disturbances' | 'Input',
      Variant[]
    >;
    feedback: Text;
    action: Text;
  };
  sanity: {
    noIncoming: Text;
    noOutgoing: Text;
    noAction: Text;
    noFeedback: Text;
    twoValues: (component: string, variable: string) => string;
    unlinkedResponsibility: (component: string, code: string) => string;
    noSignals: Text;
    unspecified: string;
    childSuffix: Labels<ComponentKind>;
  };
  stride: {
    controls: Record<ThreatCategory, string[]>;
    exposure: Record<ThreatCategory, (subject: string, other: string, signal: string) => string>;
    direction: Labels<Locus>;
    flow: Text;
    description: (exposure: string, signal: string, direction: string) => string;
    recommendation: (subject: string, controls: string[], direction: string) => string;
    shared: (names: string, owned: boolean) => string;
  };
}

export interface Messages {
  recordEditor: {
    empty: string;
    deleteWarning: string;
    confirmDelete: string;
    saving: string;
  };
  dashboard: {
    projectDetails: string;
    newEditor: string;
    projectName: string;
    projectExample: string;
    saveChanges: string;
    createProject: string;
    nameRequired: string;
    loadFailed: string;
    intro: string;
    bannerTitle: string;
    bannerBefore: string;
    bannerAfter: string;
    newProject: string;
    openFile: string;
    localProjects: string;
    search: string;
    empty: string;
    emptyHint: string;
    noMatches: string;
    details: string;
    examples: string;
    examplesIntro: string;
    insulinPump: string;
    satellite: string;
    drone: string;
    ventilator: string;
    medical: string;
    space: string;
    autonomous: string;
    loading: string;
    load: string;
    editProject: (name: string) => string;
  };
  search: {
    field: string;
    searching: string;
    empty: string;
    cap: string;
    failure: string;
    safetyConstraint: string;
  };
  projectNav: {
    purpose: string;
    structure: string;
    unsafeActions: string;
    lossScenarios: string;
    traceability: string;
    stride: string;
    business: string;
    performance: string;
    reports: string;
    saving: string;
    saved: string;
    modules: string;
    loading: string;
    notFound: string;
    openLocal: string;
    back: string;
  };
  shell: {
    workspaceNav: string;
    workspace: string;
    projects: string;
    openProject: string;
    backup: string;
    resources: string;
    methodology: string;
    about: string;
    privacy: string;
    search: string;
    fileStatus: string;
    notSaved: string;
    fileUpToDate: string;
    saveAs: string;
    offlineReady: string;
    localWorkspace: string;
    localStorage: string;
    language: string;
    theme: string;
    dismissError: string;
    dismissNotice: string;
    update: string;
    reload: string;
    opening: string;
    unavailable: string;
    editingDisabled: string;
    retry: string;
    moved: string;
    activeElsewhere: string;
    resumeDescription: string;
    busyDescription: string;
    resume: string;
    takeOver: string;
    drop: string;
    duplicate: string;
    duplicateDescription: string;
    overwrite: string;
    importCopy: string;
    helpPurpose: string;
    helpStructure: string;
    helpUnsafeActions: string;
    helpLossScenarios: string;
    helpCategories: string;
    helpStride: string;
    helpDfd: string;
    helpSecurity: string;
    helpSafety: string;
    allReferences: string;
    aboutApp: string;
    credits: string;
    source: string;
    backupDescription: string;
    downloadBackup: string;
    chooseBackup: string;
    replacePrompt: string;
    replace: string;
    backupTooLarge: string;
  };
  meta: {
    appTitle: string;
    brandSubtitle: string;
  };
  common: {
    save: string;
    cancel: string;
    edit: string;
    delete: string;
    closeDialog: string;
    description: string;
    name: string;
    previous: string;
    next: string;
    controller: string;
    any: string;
    all: string;
    priority: string;
    recommendation: string;
    mechanism: string;
    performance: string;
    requirement: string;
  };
  errors: {
    row: (number: string) => string;
    project: string;
    slotUsed: (slot: string) => string;
    invalidType: (expected: string, received: string) => string;
    invalidValue: (value: string) => string;
    invalidOption: (options: string) => string;
    tooBig: (limit: string) => string;
    tooSmall: (limit: string) => string;
    unrecognized: (keys: string) => string;
  };
  workspace: {
    copySuffix: string;
    saved: string;
    copied: string;
    opened: string;
    restored: string;
    projectFile: string;
    backupFile: string;
    backupFilename: string;
    restorePending: string;
    openFirst: string;
    notFound: string;
    filePending: string;
    editPending: string;
    wrongExtension: string;
    fileTooLarge: string;
    invalidJson: string;
    exportTooLarge: string;
    noWritePermission: string;
  };
  enums: EnumMessages;
  domain: DomainMessages;
}
