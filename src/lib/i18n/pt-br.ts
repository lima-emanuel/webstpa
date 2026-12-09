import type { Messages } from './types';

const maintenance = (subject: string) => `Verifique se ${subject} continua confiável e programe manutenções periódicas.`;
const review = (subject: string) => `Revise e teste ${subject} após alterações no sistema.`;

export const ptBr: Messages = {
  enums: {
    ucaType: {
      provided_in_wrong_order: 'Fornecida na ordem incorreta', provided_too_early: 'Fornecida cedo demais',
      provided_too_late: 'Fornecida tarde demais', not_provided: 'Não fornecida', provided: 'Fornecida',
      applied_too_long: 'Aplicada por tempo excessivo', stopped_too_soon: 'Interrompida cedo demais'
    },
    componentKind: {
      controller: 'Controlador', controlled_process: 'Processo controlado', actuator: 'Atuador', sensor: 'Sensor',
      external_system: 'Sistema externo', algorithm: 'Algoritmo', process_model: 'Modelo de processo',
      input: 'Entrada', output: 'Saída', environmental_disturbance: 'Perturbação ambiental'
    },
    dfdKind: { external_entity: 'Entidade externa', process: 'Processo', data_store: 'Armazenamento de dados', data_flow: 'Fluxo de dados' },
    scenarioCategory: {
      unsafe_controller_behavior: 'Comportamento inseguro do controlador', inadequate_feedback: 'Realimentação inadequada',
      control_path: 'Caminho de controle', controlled_process_factors: 'Fatores do processo controlado'
    },
    priority: { high: 'Alta', medium: 'Média', low: 'Baixa' },
    resource: {
      application: 'Aplicação', interface_io: 'Interface de E/S', memory: 'Memória', operating_system: 'Sistema operacional',
      physical_link: 'Conexão física', processor: 'Processador', storage: 'Armazenamento'
    },
    domain: { safety: 'Segurança operacional', security: 'Segurança da informação', business: 'Negócio' },
    requirementDomain: {
      safety: 'Segurança operacional', security: 'Segurança da informação', business: 'Negócio', consolidated_resource: 'Consolidado'
    },
    interactionKind: { conflict: 'Conflito', reinforcement: 'Reforço' },
    severity: { low: 'Baixa', medium: 'Média', high: 'Alta', critical: 'Crítica' },
    linkKind: { signal: 'Sinal', physical: 'Física', empty: 'Sem sinais' },
    locus: { source: 'Origem', link: 'Conexão', target: 'Destino' },
    strideCategory: {
      S: 'Falsificação de identidade', T: 'Adulteração', R: 'Repúdio', I: 'Divulgação de informações',
      D: 'Negação de serviço', E: 'Elevação de privilégios'
    },
    origin: { rule: 'Regra', cell: 'Célula' }
  },
  domain: {
    uca: {
      unsafe: {
        not_provided: (action) => `não fornece ${action}`,
        provided: (action) => `fornece ${action}`,
        provided_too_early: (action) => `fornece ${action} cedo demais`,
        provided_too_late: (action) => `fornece ${action} tarde demais`,
        provided_in_wrong_order: (action) => `fornece ${action} na ordem incorreta`,
        applied_too_long: (action) => `aplica ${action} por tempo excessivo`,
        stopped_too_soon: (action) => `interrompe ${action} cedo demais`
      },
      constraint: {
        not_provided: (action) => `deve fornecer ${action}`,
        provided: (action) => `não deve fornecer ${action}`,
        provided_too_early: (action) => `não deve fornecer ${action} cedo demais`,
        provided_too_late: (action) => `não deve fornecer ${action} tarde demais`,
        provided_in_wrong_order: (action) => `não deve fornecer ${action} na ordem incorreta`,
        applied_too_long: (action) => `não deve aplicar ${action} por tempo excessivo`,
        stopped_too_soon: (action) => `não deve interromper ${action} cedo demais`
      },
      anyContext: 'em qualquer contexto',
      when: (conditions) => `quando ${conditions}`,
      condition: (variable, value) => `${variable} tem o valor ${value}`,
      variable: 'Variável', unknown: 'desconhecido', controller: 'Controlador', action: 'a ação'
    },
    scenarios: {
      patterns: {
        Algorithm: [
          ['incorrect', (s) => `${s} calcula uma ação incorreta.`, review],
          ['ineffective', (s) => `${s} perde a eficácia após alterações no processo controlado.`, review],
          ['updated', (s) => `${s} recebeu uma atualização incorreta.`, review]
        ],
        Process_model: [
          ['wrong', (s) => `${s} não representa o estado atual do processo controlado.`,
            (s) => `Compare ${s} com o estado observado do processo e mantenha o modelo atualizado.`]
        ],
        Controller: [
          ['failure', (s) => `${s} falha ao enviar uma ação de controle ou receber realimentação.`, review]
        ],
        Sensor: [
          ['delayed', (s) => `${s} informa o estado tarde demais.`, (s) => `Defina e verifique o atraso máximo de realimentação de ${s}.`],
          ['wrong', (s) => `${s} informa um estado incorreto do processo.`, (s) => `Verifique a exatidão e a calibração de ${s}.`],
          ['missing', (s) => `${s} não informa o estado do processo.`, (s) => `Detecte a falta de realimentação de ${s} e defina uma resposta segura.`],
          ['failure', (s) => `${s} falha na função de monitoramento.`, maintenance]
        ],
        Feedback_of_CP: [
          ['inadequate', (s) => `A realimentação de ${s} não permite determinar o estado do processo.`,
            (s) => `Identifique e verifique a realimentação necessária de ${s} para determinar o estado do processo.`],
          ['missing', (s) => `Não há realimentação de ${s}.`, (s) => `Detecte a perda de realimentação de ${s} e defina uma resposta segura.`],
          ['delayed', (s) => `A realimentação de ${s} chega tarde demais.`, (s) => `Verifique se a realimentação de ${s} chega no prazo.`]
        ],
        Feedback_of_controller: [
          ['delayed', (s) => `A realimentação de ${s} chega com atraso.`, (s) => `Verifique se a realimentação de ${s} chega no prazo.`],
          ['missing', (s) => `Não há realimentação de ${s}.`, (s) => `Detecte e trate com segurança a falta de realimentação de ${s}.`]
        ],
        'External-information-received': [
          ['wrong', (s) => `Informações externas incorretas chegam de ${s}.`, (s) => `Valide as informações externas de ${s} antes de usá-las.`],
          ['missing', (s) => `As informações externas esperadas de ${s} não chegam.`,
            (s) => `Detecte a falta de informações de ${s} e defina uma resposta segura.`]
        ],
        Actuator: [
          ['delayed', (s) => `${s} executa tarde demais a ação comandada.`, maintenance],
          ['executed', (s) => `${s} executa uma ação que não foi comandada.`, maintenance],
          ['not-executed', (s) => `${s} recebe ou deveria receber o comando, mas não executa a ação.`, maintenance],
          ['failure', (s) => `${s} deixa de executar sua função.`, review]
        ],
        Control_action_actuator: [
          ['missing', (s) => `A ação comandada não chega a ${s}.`, (s) => `Verifique se as ações de controle chegam a ${s} e detecte ações ausentes.`],
          ['inappropriate', (s) => `Uma ação inadequada chega a ${s}.`,
            (s) => `Verifique se a ação é adequada ao estado do processo antes de enviá-la a ${s}.`]
        ],
        Control_action_CP: [
          ['missing', (s) => `Uma ação de controle direta esperada não chega a ${s}.`,
            (s) => `Detecte ações de controle diretas ausentes em ${s}.`],
          ['inappropriate', (s) => `Uma ação enviada diretamente a ${s} é inadequada para o estado do processo.`,
            (s) => `Verifique se a ação é adequada ao estado atual de ${s}.`]
        ],
        Control_action_HLC_CP: [
          ['conflicting', (s) => `Controladores de níveis hierárquicos diferentes enviam ações conflitantes a ${s}.`,
            (s) => `Defina qual controlador tem precedência quando houver comandos conflitantes para ${s}.`]
        ],
        Control_action_HLC_controller: [
          ['inappropriate', (s) => `Uma ação enviada ao controlador subordinado ${s} é inadequada.`,
            (s) => `Valide as ações de supervisão conforme o contexto operacional de ${s}.`],
          ['missing', (s) => `Uma ação de supervisão esperada não chega a ${s}.`,
            (s) => `Detecte ações de supervisão ausentes em ${s}.`],
          ['conflicting', (s) => `As ações de supervisão em ${s} entram em conflito com outras ações de controle.`,
            (s) => `Especifique como ${s} identifica e resolve ações de controle conflitantes.`]
        ],
        Environmental_disturbances: [
          ['unidentified-disturbance', (s) => `Uma perturbação ambiental não identificada afeta ${s}.`,
            (s) => `Identifique perturbações que afetam ${s} e verifique se o processo permanece dentro dos limites operacionais.`]
        ],
        Input: [
          ['missing', (s) => `Falta uma entrada necessária para ${s}.`, (s) => `Detecte entradas ausentes em ${s} e defina uma resposta segura.`],
          ['wrong', (s) => `${s} recebe uma entrada incorreta.`, (s) => `Valide as entradas de ${s} antes que afetem o processo.`]
        ]
      },
      feedback: (signals) => ` Realimentação: ${signals}.`,
      action: (name) => ` Ação de controle: ${name}.`
    },
    sanity: {
      noIncoming: (name) => `${name}: não há conexão de entrada.`,
      noOutgoing: (name) => `${name}: não há conexão de saída.`,
      noAction: (name) => `${name}: nenhuma ação de controle definida.`,
      noFeedback: (name) => `${name}: nenhuma variável de realimentação em uma conexão de entrada.`,
      twoValues: (name, variable) => `${name} / ${variable}: precisa de pelo menos dois valores discretos.`,
      unlinkedResponsibility: (name, code) => `${name} / ${code}: sem vínculo com uma restrição de segurança do sistema.`,
      noSignals: (link) => `${link}: nenhuma ação de controle ou variável associada.`,
      unspecified: 'Não especificado',
      childSuffix: {
        algorithm: 'Algoritmo/Lógica', process_model: 'Modelo de processo', input: 'Entrada',
        output: 'Saída', environmental_disturbance: 'Perturbações ambientais',
        controller: 'controlador', controlled_process: 'processo controlado', actuator: 'atuador',
        sensor: 'sensor', external_system: 'sistema externo'
      }
    },
    stride: {
      controls: {
        S: ['Autenticação', 'Proteção de segredos', 'Canal autenticado'],
        T: ['Criptografia autenticada', 'Assinaturas digitais', 'Verificações de integridade', 'Validação de entradas', 'Protocolos resistentes a adulteração'],
        R: ['Trilha de auditoria', 'Assinaturas digitais', 'Registros protegidos', 'Confirmação de recebimento', 'Carimbos de data e hora'],
        I: ['Autorização', 'Criptografia', 'Proteções de privacidade', 'Gerenciamento de segredos'],
        D: ['Autenticação', 'Autorização', 'Filtragem', 'Limitação da taxa de requisições', 'Replicação', 'Controle de vazão'],
        E: ['Restrição de entradas', 'Controle de acesso baseado em funções', 'Privilégio mínimo', 'Autenticação da origem', 'Credenciais fortes']
      },
      exposure: {
        S: (subject, other) => `Uma identidade não verificada pode se passar por ${subject} e obter confiança indevida em ${other}.`,
        T: (subject, _, signal) => `${subject} pode aceitar ou produzir alterações não autorizadas em ${signal}.`,
        R: (subject, _, signal) => `${subject} pode negar sua participação numa troca de ${signal} se não houver registro de auditoria.`,
        I: (subject, _, signal) => `Os dados de ${signal} associados a ${subject} podem ser divulgados a uma parte não autorizada.`,
        D: (subject, _, signal) => `Uma interrupção em ${subject} pode tornar ${signal} indisponível quando for necessário.`,
        E: (subject, other) => `A separação insuficiente de privilégios em ${subject} pode permitir operações não autorizadas que afetem ${other}.`
      },
      direction: { source: 'para os dados enviados', target: 'para os dados recebidos', link: 'para os dados em trânsito' },
      flow: (route) => `O fluxo de dados ${route}`,
      description: (exposure, signal, direction) => `${exposure} Contexto: ${signal} (${direction}).`,
      recommendation: (subject, controls, direction) => `${subject} deve adotar ${controls.join(' ou ').toLocaleLowerCase('pt-BR')} ${direction}.`,
      shared: (names, owned) => `Este requisito é compartilhado. ${owned ? 'As alterações e a exclusão também afetarão' : 'As alterações também afetarão'}: ${names}.`
    }
  }
};
