export type ReleaseCategory = "novo" | "melhoria" | "correcao" | "seguranca";

export interface ReleaseHighlight {
  category: ReleaseCategory;
  title: string;
  description: string;
}

export interface ReleaseNote {
  version: string;
  date: string;
  title: string;
  subtitle: string;
  highlights: ReleaseHighlight[];
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: "1.0.27",
    date: "01 de Dezembro de 2026",
    title: "Sessao protegida e preparacao segura de release",
    subtitle: "A autenticacao passou a proteger tokens contra acesso por scripts do navegador.",
    highlights: [
      { category: "seguranca", title: "Sessao em cookie HttpOnly", description: "Tokens de acesso nao sao mais persistidos no armazenamento local do navegador." },
      { category: "seguranca", title: "Personificacao protegida", description: "A sessao original do administrador permanece em cookie HttpOnly durante o suporte temporario." },
      { category: "correcao", title: "Preflight de release", description: "A lista de arquivos da versao 1.0.27 impede a inclusao acidental de arquivos fora do escopo aprovado." },
    ],
  },
  {
    version: "1.0.26",
    date: "24 de Novembro de 2026",
    title: "Vales de crédito, auditoria de produtos e otimização VPS",
    subtitle: "Vales ao portador, histórico de alterações de produtos, expiração de orçamentos e limpeza contínua.",
    highlights: [
      { category: "novo", title: "Vales de crédito e pagamento misto", description: "Suporte a vales de troca anônimos com código único e pagamento flexível com múltiplos meios e cartões." },
      { category: "novo", title: "Auditoria e histórico de produtos", description: "Rastreamento detalhado de alterações cadastrais, movimentações de estoque e reajustes de preço com identificação do operador." },
      { category: "melhoria", title: "Controle e expiração de orçamentos", description: "Definição de validade obrigatória para orçamentos e cancelamento automático de propostas vencidas." },
      { category: "melhoria", title: "Navegação rápida de estoque e vendas", description: "Submenus retráteis e organizados no menu lateral corporativo para itens de estoque e operações comerciais." },
      { category: "seguranca", title: "Limpeza de disco VPS e blindagem de dados", description: "Rotina automática de expurgo de imagens Docker órfãs na Oracle VPS e proteção estrita de contas ativas." },
    ],
  },
  {
    version: "1.0.25",
    date: "19 de Novembro de 2026",
    title: "Cadastro de clientes e segurança no varejo",
    subtitle: "Cadastro por link, isolamento do caixa e proteções adicionais para operações e logs.",
    highlights: [
      { category: "novo", title: "Cadastro de clientes por link", description: "Envie um link temporário para que o cliente preencha os próprios dados, com escolha entre CPF e CNPJ." },
      { category: "melhoria", title: "Isolamento do caixa de varejo", description: "Separa as contas internas de caixa das contas bancárias exibidas nas operações financeiras." },
      { category: "seguranca", title: "Proteção de uploads e registros de erro", description: "Limita tentativas de envio de arquivos e mascara campos sensíveis registrados nos logs." },
      { category: "seguranca", title: "Atualização de dependência transitiva", description: "Atualiza a dependência effect para uma versão corrigida, sem alterar a versão principal do Prisma." },
    ],
  },
  {
    version: "1.0.24",
    date: "11 de Novembro de 2026",
    title: "Comprovante de venda em produção",
    subtitle: "Estilos de impressão compatíveis com a política de segurança do site.",
    highlights: [
      { category: "correcao", title: "Layout do comprovante", description: "Aplica o nonce de segurança ao HTML do comprovante para manter o visual A4 e térmico em produção." },
    ],
  },
  {
    version: "1.0.23",
    date: "11 de Novembro de 2026",
    title: "Composicao de preco e numeracao de vendas",
    subtitle: "Markup acima de 100%, numeracao reservada no checkout e protecao de scripts por nonce.",
    highlights: [
      { category: "novo", title: "Composicao de preco", description: "Custos detalhados e markup de lucro sobre o custo, inclusive acima de 100%, com calculo de preco e margem efetiva." },
      { category: "correcao", title: "Numero da venda no checkout", description: "Corrige a consulta da sequencia e exibe o numero reservado antes de concluir a venda." },
      { category: "seguranca", title: "Politica de scripts", description: "A CSP de producao usa nonce por requisicao para scripts inline permitidos pelo Next.js." },
    ],
  },
  {
    version: "1.0.22",
    date: "11 de Novembro de 2026",
    title: "Relatórios gerenciais e aprimoramentos em vendas",
    subtitle: "Novos relatórios operacionais, controles de pedidos e reforços de segurança no acesso aos dados.",
    highlights: [
      { category: "novo", title: "Central de relatórios gerenciais", description: "Relatórios de vendas, estoque e finanças com filtros, paginação e exportação para apoiar a operação do varejo." },
      { category: "melhoria", title: "Fluxos de venda e caixa", description: "Aprimoramentos em preços, pagamentos, recibos, devoluções, vendas pendentes e listagens de pedidos." },
      { category: "seguranca", title: "Permissões financeiras nos relatórios", description: "Relatórios de recebimentos e pagamentos validam as permissões financeiras antes de consultar dados." },
      { category: "seguranca", title: "Isolamento do contrato compartilhado", description: "A consulta do link público confirma que o contrato pertence à mesma empresa do compartilhamento." },
    ],
  },
  {
    version: "1.0.21",
    date: "06 de Novembro de 2026",
    title: "Varejo, produtos e gestão da equipe",
    subtitle: "Novo painel da loja, catálogo mais organizado e melhorias nos cadastros e acessos.",
    highlights: [
      { category: "novo", title: "Painel da loja", description: "Resumo de vendas e pendências, acessos personalizáveis e previsão do tempo para a cidade selecionada." },
      { category: "melhoria", title: "Catálogo de produtos", description: "Listagem compacta, fotos ampliadas, destaque da seleção e ordenação salva, com botões seguindo o tema escolhido." },
      { category: "novo", title: "Preços e vendedores", description: "Margem de lucro editável, permissões de desconto e acréscimo, histórico de preços e cadastro completo de vendedores." },
      { category: "correcao", title: "Validação de cadastros e acesso", description: "Verificação de GTIN e duplicidade, códigos de grade vinculados ao produto e acesso de usuários existentes sem redirecionamento indevido." },
      { category: "seguranca", title: "Proteção de acesso e atualização", description: "Melhorias na proteção das sessões, isolamento dos dados da empresa e validação das atualizações do sistema." },
    ],
  },
  {
    version: "1.0.20",
    date: "01 de Outubro de 2026",
    title: "Visualizador Lightbox de Mídias, Pré-visualização e Downloads",
    subtitle: "Novo visualizador imersivo para fotos e documentos PDF, abertura rápida em nova aba com Blob URLs e downloads otimizados em Ativos, Pessoas e Contratos.",
    highlights: [
      {
        category: "novo",
        title: "Visualizador Lightbox de Fotos e Documentos PDF",
        description:
          "Novo modal de visualização imersiva para fotos e arquivos PDF com tecla de atalho ESC, controle de zoom, download com um clique e suporte a telas cheias.",
      },
      {
        category: "melhoria",
        title: "Abertura Segura em Nova Aba e Download com Blob URLs",
        description:
          "Conversão transparente de mídias Base64 em objetos Blob na memória, permitindo abrir arquivos pesados em nova aba sem limitações de URL e liberando memória automaticamente.",
      },
      {
        category: "melhoria",
        title: "Pré-visualização Integrada em Ativos, Pessoas e Contratos",
        description:
          "Galeria aprimorada em cadastros e históricos de Imóveis, Pessoas e Contratos, facilitando a conferência rápida de fotos de perfil, comprovantes e contratos assinados.",
      },
    ],
  },
  {
    version: "1.0.19",
    date: "29 de Setembro de 2026",
    title: "Compressão de Imagens, Manutenção de Ativos & Notificação de Versões",
    subtitle: "Otimização automática de imagens no upload, novo modal de agendamento de manutenção e sistema de avisos de versão no primeiro acesso.",
    highlights: [
      {
        category: "novo",
        title: "Compressão Inteligente de Fotos no Upload de Imóveis",
        description:
          "Fotos anexadas aos imóveis agora são compactadas automaticamente no navegador antes do envio, acelerando uploads e economizando largura de banda e armazenamento.",
      },
      {
        category: "novo",
        title: "Modal de Agendamento e Manutenção de Ativos",
        description:
          "Novo fluxo dedicado para registro de manutenções preventivas e corretivas diretamente integrado à agenda operacional.",
      },
      {
        category: "novo",
        title: "Avisos de Novidades da Versão no Primeiro Acesso",
        description:
          "Popup automático apresentando melhorias e novas funcionalidades aos usuários logo após o deploy de cada versão.",
      },
      {
        category: "melhoria",
        title: "Performance e Responsividade em Ativos e Pessoas",
        description:
          "Refinamentos na tabela de imóveis, modais de cadastro de pessoas e sincronização de contratos.",
      },
      {
        category: "correcao",
        title: "Compatibilidade de ENUMs no Banco de Dados",
        description:
          "Ajuste na tipagem de consultas SQL garantindo estabilidade e inicialização limpa dos serviços.",
      },
    ],
  },
  {
    version: "1.0.18",
    date: "29 de Setembro de 2026",
    title: "Novo Dashboard, Gestão de Ativos & Contratos Públicos",
    subtitle: "Uma das maiores atualizações do Contrx, trazendo arquitetura modular, novo painel inteligente e compartilhamento seguro de contratos.",
    highlights: [
      {
        category: "novo",
        title: "Novo Módulo de Dashboard com Métricas em Tempo Real",
        description:
          "Novo painel inteligente com taxa de ocupação de ativos, evolução financeira de receitas e despesas, alertas de vencimento e checklist de onboarding.",
      },
      {
        category: "novo",
        title: "Status Operacional de Imóveis & Ativos",
        description:
          "Controle dinâmico de disponibilidade dos imóveis (Disponível, Alugado, Em Manutenção ou Inativo), com sincronização automática com contratos ativos.",
      },
      {
        category: "novo",
        title: "Visualização e Compartilhamento Público de Contratos",
        description:
          "Geração de links seguros com hash criptográfico para clientes e parceiros consultarem e imprimirem contratos sem necessidade de login.",
      },
      {
        category: "melhoria",
        title: "Modularização Completa das Telas de Pessoas e Financeiro",
        description:
          "Filtros avançados, cards para visualização mobile e modais mais rápidos e leves nas telas de Pessoas, Contas a Pagar e Contas a Receber.",
      },
      {
        category: "melhoria",
        title: "Impressão e Pré-Visualização de Documentos",
        description:
          "Novo modal de pré-visualização de modelos de impressão e recibos na aba de configurações.",
      },
      {
        category: "seguranca",
        title: "Hardening de Consultas e Proteção de Banco",
        description:
          "Isolamento rigoroso por empresa em todas as novas rotas, sanitização de consultas SQL e validação preventiva contra erros de tipagem.",
      },
      {
        category: "correcao",
        title: "Estorno Seguro de Lançamentos Bancários",
        description:
          "Ao cancelar ou reverter um recebimento ou pagamento, as movimentações de saldo bancário correspondentes são estornadas de forma automática e consistente.",
      },
    ],
  },
  {
    version: "1.0.17",
    date: "24 de Setembro de 2026",
    title: "Conciliação Bancária Avançada & Padronização ERP",
    subtitle: "Aprimoramentos profundos no fluxo de conciliação e acabamento visual do sistema.",
    highlights: [
      {
        category: "novo",
        title: "Modal Unificado de Movimentação Bancária",
        description:
          "Interface completa para transferências entre contas, lançamentos avulsos e conciliação direta no extrato.",
      },
      {
        category: "melhoria",
        title: "Refinamento Visual ERP e Tipografia",
        description:
          "Alinhamento profissional de fontes, tabelas com rolagem suave no mobile e cards de métricas padronizados.",
      },
      {
        category: "correcao",
        title: "Tratamento de Exceções e Telemetria",
        description:
          "Captura detalhada de erros no backend com prevenção de travamentos em chamadas de API assíncronas.",
      },
    ],
  },
  {
    version: "1.0.16",
    date: "10 de Setembro de 2026",
    title: "Estorno Financeiro & Gestão de Bancos",
    subtitle: "Controle robusto de saldo e reversão de baixas financeiras.",
    highlights: [
      {
        category: "novo",
        title: "Estorno Automático no Contas a Receber e a Pagar",
        description:
          "Reversão em cadeia com estorno simultâneo de lançamentos bancários e recomposição de saldos de contas correntes.",
      },
      {
        category: "melhoria",
        title: "Filtros Persistentes nas Listagens",
        description:
          "Memorização de filtros por período, cliente e status para maior agilidade operacional no dia a dia.",
      },
    ],
  },
];

export function getReleaseNoteForVersion(version: string): ReleaseNote | undefined {
  const cleanVersion = version.replace(/^v/, "").trim();
  return RELEASE_NOTES.find((note) => note.version === cleanVersion);
}

export function getLatestReleaseNote(): ReleaseNote {
  return RELEASE_NOTES[0];
}
