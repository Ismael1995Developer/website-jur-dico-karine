# PLANO_MESTRE_LEGISPRO

## 1. Visão do Produto

**LegisPro** será um SaaS jurídico completo, criado a partir da base funcional do sistema atual da Karine Paulino Advocacia, preservando o que já funciona e evoluindo a solução para atender:

- Advogados autônomos;
- Escritórios de advocacia;
- Departamentos jurídicos de empresas.

A LeadForge Digital será a responsável pelo produto, cobrança, comercialização e divulgação.

O sistema atual da Karine será tratado como **tenant piloto**, mas os dados atuais devem ser preservados em ambiente seguro durante toda a transição.

---

## 2. Princípios do Projeto

1. Não reconstruir do zero o que já funciona bem.
2. Preservar 100% dos dados atuais da Karine.
3. Evoluir por módulos independentes.
4. Todo módulo comercial deve respeitar:
   - Tenant;
   - Entitlement;
   - RBAC;
   - Scope;
   - Audit Log.
5. IA será uma capacidade transversal da plataforma.
6. Funcionalidades pagas devem ser separadas entre:
   - plano;
   - add-on;
   - consumo.
7. Código open source só poderá ser adotado após validação de licença para uso comercial.
8. Nenhum deploy crítico sem testes, checkpoint Git e validação de produção.
9. Karine será o ambiente piloto antes do lançamento público.
10. O site institucional atual da Karine será separado do SaaS.

---

# FASE 0 — ESTABILIZAÇÃO FINAL DA BASE KARINE

## [ÉPICO] Estabilização e Segurança

### [TAREFA] Concluir bugs e RBAC pendentes

### [CRITÉRIOS DE ACEITE]

- Bugs P0/P1 encerrados ou justificados;
- RBAC com ação + escopo validado;
- Testes automatizados verdes;
- Build, TypeScript, lint, prettier e Prisma validate aprovados;
- Nenhuma regressão conhecida;
- Nenhum secret novo versionado.

### [TAREFA] Criar release de segurança da base atual

### [CRITÉRIOS DE ACEITE]

- Tag Git da última versão estável;
- Backup de banco validado;
- Snapshot da aplicação atual;
- Procedimento de rollback documentado.

---

# FASE 1 — PROTEÇÃO DOS DADOS DA KARINE

## [ÉPICO] Banco Paralelo e Migração Segura

### [TAREFA] Criar banco paralelo para o novo LegisPro

### [CRITÉRIOS DE ACEITE]

- Banco novo isolado da produção atual;
- Credenciais separadas;
- Nenhuma alteração destrutiva no banco atual;
- Backup completo antes da primeira migração;
- Logs de migração disponíveis.

### [TAREFA] Criar estratégia de migração Karine → LegisPro

### [CRITÉRIOS DE ACEITE]

- Inventário de tabelas;
- Mapeamento de campos;
- Migração idempotente;
- Dry-run;
- Relatório de inconsistências;
- Rollback;
- Comparação de contagens antes/depois;
- Validação manual de clientes, processos, financeiro, agenda e documentos.

### [TAREFA] Criar rotina de backup

### [CRITÉRIOS DE ACEITE]

- Backup automático;
- Retenção definida;
- Teste periódico de restauração;
- Backup antes de migrations críticas.

---

# FASE 2 — SEPARAÇÃO KARINE / LEGISPRO

## [ÉPICO] Separação do Site Institucional

### [TAREFA] Extrair o site da Karine para projeto próprio

### [CRITÉRIOS DE ACEITE]

- Site institucional separado do painel SaaS;
- SEO e URLs preservados;
- Formulários continuam funcionando;
- Repositório preparado para migração posterior;
- Nenhuma dependência desnecessária do SaaS.

## [ÉPICO] Rebranding do Produto

### [TAREFA] Renomear o produto para LegisPro

### [CRITÉRIOS DE ACEITE]

- Nome atualizado;
- Variáveis/configurações sem referência indevida à Karine;
- Identidade SaaS separada da identidade do escritório;
- Tema do tenant Karine preservado.

---

# FASE 3 — FUNDAÇÃO SAAS

## [ÉPICO] Multi-Tenancy

### [TAREFA] Criar Tenant / Workspace

### [CRITÉRIOS DE ACEITE]

- Cada escritório/departamento pertence a um tenant;
- Isolamento total de dados entre tenants;
- Testes anti-IDOR;
- Toda entidade de negócio relevante associada a tenant;
- Queries críticas filtradas por tenant.

### [TAREFA] Suportar múltiplas filiais/CNPJs

### [CRITÉRIOS DE ACEITE]

- Tenant pode possuir várias unidades;
- Filial adicional é item cobrável;
- Usuário pode ser limitado a uma ou mais unidades;
- Financeiro e relatórios podem filtrar por unidade.

## [ÉPICO] Entitlements

### [TAREFA] Criar motor de recursos contratados

### [CRITÉRIOS DE ACEITE]

- Plano define features;
- Add-ons podem ser ativados separadamente;
- Consumo pode ser medido;
- RBAC e Entitlement são independentes.

---

# FASE 4 — BILLING LEADFORGE + MERCADO PAGO

## [ÉPICO] Cobrança SaaS

### [TAREFA] Reaproveitar o módulo de cobrança da LeadForge Digital

### [CRITÉRIOS DE ACEITE]

- Código/licença interna confirmada;
- Módulo desacoplado do produto original;
- Adaptação para LegisPro;
- Testes próprios;
- Nenhum acoplamento indevido com LeadForge SaaS original.

### [TAREFA] Integrar Mercado Pago

### [CRITÉRIOS DE ACEITE]

- Stripe removido do escopo;
- Assinatura recorrente;
- Cobrança automática;
- Webhooks idempotentes;
- Status de pagamento sincronizado;
- Falha de pagamento tratada;
- Retry controlado;
- Cancelamento;
- Upgrade/downgrade;
- Histórico de cobrança.

### [TAREFA] Criar planos, usuários adicionais, filiais e add-ons

### [CRITÉRIOS DE ACEITE]

- Plano por escritório;
- Quantidade de usuários incluídos;
- Usuário adicional cobrado;
- Filial adicional cobrada;
- Add-ons habilitados por entitlement;
- Consumos faturáveis registrados.

---

# FASE 5 — ARMAZENAMENTO E GOOGLE DRIVE

## [ÉPICO] Storage Híbrido

### [TAREFA] Integrar Google Drive

### [CRITÉRIOS DE ACEITE]

- OAuth seguro;
- Escritório pode conectar conta;
- Arquivos jurídicos armazenados com referência no LegisPro;
- Permissões respeitadas;
- Revogação da conexão suportada.

### [TAREFA] Criar franquia de armazenamento

### [CRITÉRIOS DE ACEITE]

- Limite por plano;
- Excedente contabilizado;
- Pacote extra de armazenamento;
- Dashboard de uso;
- Alertas de limite.

---

# FASE 6 — PRIMEIRA GRANDE FEATURE: CAPTURA AUTOMÁTICA DE PROCESSOS

## [ÉPICO] Captura por OAB

### [TAREFA] Auditar a API existente de processos/movimentações

### [CRITÉRIOS DE ACEITE]

- Documentação lida;
- Endpoints mapeados;
- Limites;
- Custos;
- Webhooks/polling;
- LGPD;
- Erros;
- Rate limits;
- Modelo de cobrança por OAB entendido.

### [TAREFA] Cadastrar OAB monitorada

### [CRITÉRIOS DE ACEITE]

- OAB + UF;
- Cada OAB adicional contabilizada;
- Limite por plano;
- Cobrança adicional;
- Tenant isolado.

### [TAREFA] Capturar processos automaticamente

### [CRITÉRIOS DE ACEITE]

- Deduplicação por CNJ;
- Preview antes da importação;
- Associar a cliente existente;
- Criar cliente;
- Ignorar;
- Registrar origem da captura.

### [TAREFA] Sincronizar movimentações

### [CRITÉRIOS DE ACEITE]

- Nova movimentação atualiza timeline;
- Notificação;
- IA pode resumir;
- Sugestão de tarefa/prazo;
- Nenhuma ação jurídica crítica automática sem confirmação.

---

# FASE 7 — DOMÍNIO JURÍDICO CONECTADO

## [ÉPICO] Processo + Ação Jurídica

### [TAREFA] Definir Process como fonte de verdade

### [CRITÉRIOS DE ACEITE]

- Processo é entidade principal;
- Kanban é projeção operacional;
- Card criado automaticamente com processo;
- Status sincronizados;
- Sem duplicação incoerente.

## [ÉPICO] Timeline Jurídica

### [TAREFA] Criar timeline universal por eventos

### [CRITÉRIOS DE ACEITE]

- Lead recebido;
- Atendimento;
- Contrato;
- Documento;
- Processo;
- Movimentação;
- Audiência;
- Pagamento;
- Assinatura;
- Acordo;
- Tudo cronológico e auditável.

---

# FASE 8 — CRM JURÍDICO

## [ÉPICO] CRM Completo

### [TAREFA] Evoluir CRM existente

### [CRITÉRIOS DE ACEITE]

- Lead;
- Origem;
- Campanha;
- Área do direito;
- Responsável;
- Score;
- Temperatura;
- Etapas;
- Follow-up;
- Motivo de perda;
- Conversão lead → cliente;
- Indicadores por advogado/canal.

### [TAREFA] Criar automações configuráveis

### [CRITÉRIOS DE ACEITE]

- Evento;
- Condição;
- Ação;
- Ativar/desativar;
- Logs de execução;
- Sem loops;
- RBAC;
- Auditoria.

---

# FASE 9 — ATENDIMENTO JURÍDICO

## [ÉPICO] Atendimento e Cobrança

### [TAREFA] Cobrar atendimento manualmente

### [CRITÉRIOS DE ACEITE]

- Cliente;
- Duração;
- Valor;
- Tipo de atendimento;
- Lançamento financeiro;
- Histórico no cliente.

### [TAREFA] Criar automação pós-atendimento

### [CRITÉRIOS DE ACEITE]

- Converter lead em cliente;
- Criar processo opcional;
- Gerar contrato;
- Gerar procuração;
- Gerar declaração de hipossuficiência;
- Criar checklist;
- Solicitar documentos;
- Usuário confirma antes da execução.

---

# FASE 10 — DOCUMENTOS JURÍDICOS

## [ÉPICO] Editor de Documentos

### [TAREFA] Criar editor visual com variáveis

### [CRITÉRIOS DE ACEITE]

- TipTap ou equivalente;
- Paleta de variáveis;
- Preview;
- Templates;
- Versionamento;
- Permissões;
- Compatibilidade com placeholders atuais.

### [TAREFA] Geração server-side

### [CRITÉRIOS DE ACEITE]

- PDF pesquisável;
- Texto selecionável;
- Identidade visual;
- Sem rasterização;
- Download seguro;
- Registro na timeline.

### [TAREFA] Exportar DOCX

### [CRITÉRIOS DE ACEITE]

- Documento editável;
- Formatação preservada;
- Variáveis substituídas.

---

# FASE 11 — ASSINATURA ELETRÔNICA

## [ÉPICO] SignatureProvider

### [TAREFA] Pesquisar Clicksign, ZapSign, DocuSign e alternativas

### [CRITÉRIOS DE ACEITE]

- Preço;
- API;
- Webhook;
- SLA;
- LGPD;
- Certificação;
- Evidências;
- Documentação;
- Limites;
- White-label.

### [TAREFA] Implementar primeiro provedor

### [CRITÉRIOS DE ACEITE]

- Enviar documento;
- Signatários;
- Status;
- Webhook;
- Documento assinado;
- Hash/evidências;
- Timeline.

### [TAREFA] Planejar assinatura própria LegisPro

### [CRITÉRIOS DE ACEITE]

- Estudo jurídico/técnico;
- ICP-Brasil/certificado oficial quando aplicável;
- Segurança;
- Validade jurídica;
- Auditoria;
- Custos.

---

# FASE 12 — IA TRANSVERSAL + CRÉDITOS

## [ÉPICO] AI Platform

### [TAREFA] Criar AIProvider

### [CRITÉRIOS DE ACEITE]

- OpenAI;
- Anthropic;
- Modo automático;
- Modo manual em Configurações;
- Fallback;
- Timeout;
- Retry;
- Auditoria.

### [TAREFA] Criar carteira de créditos

### [CRITÉRIOS DE ACEITE]

- Compra de créditos;
- Saldo;
- Débito por uso;
- Extrato;
- Tenant;
- Usuário;
- Feature;
- Modelo;
- Tokens;
- Custo do provider;
- Margem LegisPro.

### [TAREFA] Precificação de IA

### [CRITÉRIOS DE ACEITE]

- Custos atuais dos provedores pesquisados no momento da implementação;
- Câmbio;
- Taxas;
- Gateway;
- Infra;
- Margem;
- Reserva para variação cambial.

## [ÉPICO] IA por Módulo

### [TAREFA] IA em Processos

### [CRITÉRIOS DE ACEITE]

- Resumo;
- Movimentações;
- Timeline;
- Sugestão de próximos passos;
- Sugestão de tarefas/prazos;
- Confirmação humana.

### [TAREFA] IA em Documentos

### [CRITÉRIOS DE ACEITE]

- Revisão;
- Resumo;
- Extração;
- Organização;
- Rascunho;
- Preenchimento de template.

### [TAREFA] IA em CRM

### [CRITÉRIOS DE ACEITE]

- Resumo do lead;
- Classificação;
- Follow-up;
- Histórico.

### [TAREFA] IA em Agenda/Tarefas

### [CRITÉRIOS DE ACEITE]

- Organizar tarefas;
- Sugerir prioridades;
- Preparar reuniões;
- Criar lembretes.

### [TAREFA] IA em Financeiro

### [CRITÉRIOS DE ACEITE]

- Explicar indicadores;
- Resumir período;
- Sinalizar anomalias;
- Não alterar valores sem confirmação.

---

# FASE 13 — PORTAL DO CLIENTE

## [ÉPICO] Portal

### [TAREFA] Criar acesso do cliente

### [CRITÉRIOS DE ACEITE]

- Disponível no plano intermediário e superior;
- Processo;
- Documentos;
- Contratos;
- Pagamentos;
- Mensagens;
- Eventos;
- Solicitações;
- Upload seguro;
- Assinatura.

---

# FASE 14 — FINANCEIRO JURÍDICO

## [ÉPICO] Financeiro Integrado

### [TAREFA] Vincular financeiro a cliente/processo/acordo/atendimento

### [CRITÉRIOS DE ACEITE]

- Honorários;
- Consulta;
- Acordo;
- Sucumbência;
- Despesas;
- Custas;
- Repasse;
- Diligência;
- Outros.

### [TAREFA] Drill-down obrigatório em indicadores

### [CRITÉRIOS DE ACEITE]

- Todo indicador clicável;
- Tela detalhada;
- Registros que formam o valor;
- Filtros;
- Soma auditável;
- Exportação.

---

# FASE 15 — HONORÁRIOS

## [ÉPICO] Calculadora de Honorários

### [TAREFA] Criar tabela editável por seccional

### [CRITÉRIOS DE ACEITE]

- Estado;
- Vigência;
- Serviço;
- Valor mínimo;
- Percentual;
- Fonte;
- Escritório pode sobrescrever;
- Histórico de alterações.

---

# FASE 16 — CHECKLISTS E PRÉ-AUDIÊNCIA

## [ÉPICO] Checklists Jurídicos

### [TAREFA] Criar templates de checklist

### [CRITÉRIOS DE ACEITE]

- Pré-audiência;
- Peticionamento;
- Documentos;
- Atendimento;
- Processo;
- Checklist customizável.

### [TAREFA] IA para checklist

### [CRITÉRIOS DE ACEITE]

- IA sugere;
- Usuário aprova;
- Nenhuma alteração automática crítica.

---

# FASE 17 — GESTÃO DE DILIGÊNCIAS

## [ÉPICO] Diligências Premium

### [TAREFA] Criar módulo de diligências

### [CRITÉRIOS DE ACEITE]

- Protocolo;
- Cópia;
- Audiência;
- Despacho;
- Correspondente;
- Diligência externa;
- Prazo;
- Custo;
- Valor cobrado;
- Financeiro integrado;
- Processo/cliente vinculados.

---

# FASE 18 — SITE JURÍDICO COMO ADD-ON

## [ÉPICO] LegisPro Sites

### [TAREFA] Criar template inicial

### [CRITÉRIOS DE ACEITE]

- Hero;
- About;
- Services;
- Contact;
- Footer;
- Blog;
- Agendamento;
- Responsivo;
- SEO;
- WhatsApp.

### [TAREFA] Configurar tenant/site

### [CRITÉRIOS DE ACEITE]

- Logo;
- Cores;
- Telefone;
- WhatsApp;
- Áreas;
- Advogados;
- Endereço;
- SEO;
- Domínio.

### [TAREFA] Criar módulo futuro de templates

### [CRITÉRIOS DE ACEITE]

- Arquitetura preparada;
- Apenas 1 template no MVP;
- Novos templates adicionáveis sem quebrar o existente.

---

# FASE 19 — BUSCA GLOBAL, PRODUTIVIDADE E MELHORIAS

## [ÉPICO] Produtividade

### [TAREFA] Busca global

### [CRITÉRIOS DE ACEITE]

- Cliente;
- CPF/CNPJ;
- CNJ;
- Processo;
- Documento.

### [TAREFA] Central de notificações

### [CRITÉRIOS DE ACEITE]

- Prioridade;
- Lidas/não lidas;
- Link para contexto;
- Preferências.

### [TAREFA] Filtros salvos

### [CRITÉRIOS DE ACEITE]

- Por usuário;
- Por módulo;
- Reutilizável.

### [TAREFA] Dashboard por advogado

### [CRITÉRIOS DE ACEITE]

- Leads;
- Processos;
- Tarefas;
- Receita;
- Conversão;
- Agenda.

### [TAREFA] Conflict Check

### [CRITÉRIOS DE ACEITE]

- Cliente;
- Parte contrária;
- CPF/CNPJ;
- Processos;
- Alertas antes do aceite.

### [TAREFA] Gestão de testemunhas e provas

### [CRITÉRIOS DE ACEITE]

- Processo;
- Pessoa;
- Contato;
- Observações;
- Documentos;
- Status.

---

# FASE 20 — OPEN SOURCE

## [ÉPICO] Catálogo Open Source

### [TAREFA] Criar processo de análise

### [CRITÉRIOS DE ACEITE]

Cada candidato deve registrar:

- Nome;
- Repositório;
- Licença;
- Uso comercial permitido;
- Obrigação de atribuição;
- Copyleft;
- Atividade recente;
- Segurança;
- Dependências;
- Testes;
- Compatibilidade de stack;
- Recomendação.

### [TAREFA] Criar lista de componentes/libs aprovados

### [CRITÉRIOS DE ACEITE]

- Somente licenças compatíveis;
- Sem código copiado de licença inadequada;
- Decisão documentada.

---

# FASE 21 — OBSERVABILIDADE E AUDITORIA

## [ÉPICO] Audit Trail

### [TAREFA] Criar auditoria transversal

### [CRITÉRIOS DE ACEITE]

Registrar:

- Tenant;
- Usuário;
- Ação;
- Entidade;
- Antes/depois;
- Data/hora;
- IP/session quando aplicável.

### [TAREFA] Logging estruturado

### [CRITÉRIOS DE ACEITE]

- Logs centralizados;
- Correlation ID;
- Redação de PII;
- Sem secrets;
- Erros pesquisáveis.

---

# FASE 22 — ABA MELHORIAS / ROADMAP

## [ÉPICO] Transparência de Produto

### [TAREFA] Criar aba "Melhorias"

### [CRITÉRIOS DE ACEITE]

- Em análise;
- Planejado;
- Em desenvolvimento;
- Beta;
- Lançado;
- Descrição;
- Data estimada opcional;
- Plano/add-on associado;
- Usuário pode acompanhar.

### [TAREFA] Permitir feedback/voto futuro

### [CRITÉRIOS DE ACEITE]

- Arquitetura preparada;
- Sem obrigatoriedade no MVP.

---

# FASE 23 — SITE DA LEADFORGE E LANÇAMENTO

## [ÉPICO] Comercialização

### [TAREFA] Criar página LegisPro no site da LeadForge

### [CRITÉRIOS DE ACEITE]

- Página pronta;
- SEO;
- Captura de interesse;
- Inicialmente desativada/não divulgada;
- Ativação somente após piloto.

### [TAREFA] Tenant piloto Karine

### [CRITÉRIOS DE ACEITE]

- Uso real;
- Feedback;
- Métricas;
- Zero perda de dados;
- Bugs P0 resolvidos antes do lançamento.

### [TAREFA] Preparar lançamento

### [CRITÉRIOS DE ACEITE]

- Data definida;
- Campanha;
- Landing page;
- Planos;
- Onboarding;
- Suporte;
- Analytics;
- SLA.

---

# FASE 24 — PLANOS COMERCIAIS

## [ÉPICO] Planos

### [TAREFA] Plano Básico — Advogado Autônomo

### [CRITÉRIOS DE ACEITE]

Foco em advogado individual:

- CRM;
- Clientes;
- Processos;
- Agenda;
- Financeiro;
- Documentos básicos;
- Usuários limitados;
- IA por créditos;
- Captura por OAB conforme franquia/consumo.

### [TAREFA] Plano Intermediário

### [CRITÉRIOS DE ACEITE]

- Portal do cliente;
- Mais usuários;
- Automações;
- Relatórios;
- Recursos colaborativos;
- Mais storage/franquia.

### [TAREFA] Plano Superior

### [CRITÉRIOS DE ACEITE]

- Mais usuários;
- Mais filiais;
- Recursos avançados;
- Relatórios executivos;
- Automação ampliada;
- Portal completo;
- Suporte superior.

### [TAREFA] Add-ons

### [CRITÉRIOS DE ACEITE]

- Site jurídico;
- Filial adicional;
- Usuário adicional;
- Armazenamento adicional;
- Diligências;
- Assinatura;
- Captura adicional;
- Outros módulos premium.

### [TAREFA] Consumo

### [CRITÉRIOS DE ACEITE]

- IA;
- Assinaturas;
- OAB monitorada;
- Processos/movimentações quando aplicável;
- Storage excedente.

---

# FASE 25 — DOCUMENTAÇÃO DO PROJETO

## [ÉPICO] Documentação Oficial

### [TAREFA] Manter documentação versionada

### [CRITÉRIOS DE ACEITE]

Documentos mínimos:

- `PLANO_MESTRE_LEGISPRO.md`
- `ARQUITETURA_LEGISPRO.md`
- `MODELO_DE_DADOS.md`
- `RBAC_E_ENTITLEMENTS.md`
- `BILLING_MERCADO_PAGO.md`
- `AI_PLATFORM.md`
- `PROCESS_CAPTURE.md`
- `SIGNATURE_PLATFORM.md`
- `OPEN_SOURCE_CATALOG.md`
- `MIGRACAO_KARINE.md`
- `ROADMAP_PRODUTO.md`
- `DEPLOY_E_ROLLBACK.md`

---

# ORDEM RECOMENDADA DE EXECUÇÃO

1. Estabilização final;
2. Backup e banco paralelo;
3. Separação do site Karine;
4. Rebranding para LegisPro;
5. Tenant + multi-filial;
6. Entitlements;
7. Billing LeadForge + Mercado Pago;
8. Captura automática por OAB;
9. Processo/Ação/Timeline;
10. Atendimento + financeiro integrado;
11. Documentos + PDF + assinatura;
12. IA + créditos;
13. CRM + automações;
14. Portal do cliente;
15. Site jurídico add-on;
16. Diligências/checklists/honorários;
17. Busca global e produtividade;
18. Aba Melhorias;
19. Tenant piloto Karine;
20. Página LeadForge;
21. Lançamento comercial.

---

# REGRA DE GOVERNAÇA PARA NOVAS FEATURES

Toda nova feature deve responder antes de ser implementada:

1. É Core, Plano, Add-on ou Consumo?
2. Qual tenant possui o dado?
3. Qual entitlement habilita?
4. Qual permissão RBAC controla?
5. Existe scope?
6. Gera Audit Log?
7. Gera evento de Timeline?
8. IA pode atuar?
9. Pode gerar custo?
10. Precisa aparecer em indicadores?
11. Indicador terá drill-down?
12. Existe impacto LGPD?
13. Existe projeto open source útil?
14. A licença permite uso comercial?
15. Quais testes impedem regressão?

---

# STATUS INICIAL

**Produto:** LegisPro  
**Empresa:** LeadForge Digital  
**Tenant piloto:** Karine Paulino Advocacia  
**Billing:** Mercado Pago  
**IA:** OpenAI + Anthropic  
**Captura processual:** API existente, cobrança por OAB salva  
**Portal do cliente:** Planos Intermediário e Superior  
**Site jurídico:** Add-on, 1 template inicial  
**Storage:** LegisPro + integração Google Drive + cobrança de excedente  
**Lançamento:** após piloto Karine e validação operacional  
**Nome comercial:** LegisPro  
**Logo:** pendente de localizar no projeto LegisPro antigo ou criar novo
