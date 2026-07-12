# Non-Goals — ColabMB

> O que o sistema **deliberadamente não faz**. Nenhum agente deve implementar itens desta lista. Criar recursos fora da especificação é violação de escopo.

## 1. Não-objetivos de produto (permanentes)

| Non-goal | Por quê |
|---|---|
| **Modelos/templates prontos de documento** | Princípio explícito: cada projeto define seu funcionamento; documentos começam em branco ou com estrutura manual do criador. |
| **Votação formal / deliberação institucional** | Reações são termômetro identificado, nunca votação; nenhuma automação pode ser condicionada a contagem de reações. Integração com assembleias é apenas hipótese futura (Fase 3, "caso algum dia seja desejada"). |
| **Edição ou contribuição anônima** | Colaboração identificada é princípio central. |
| **Exclusão física de conteúdo no fluxo normal** | Histórico permanente; tudo é estado/soft delete. |
| **Contas fora do domínio "@mensa"** | Acesso exclusivamente institucional. Público externo só lê versões explicitamente publicadas para fora. |
| **Exposição de e-mail entre usuários** | Perfil expõe nome, MB, foto opcional e vínculos — nunca e-mail. |
| **Jargão de Git na interface** | Nada de "branch", "fork", "PR", "merge", "commit" visível ao usuário. |
| **Estrutura obrigatória de documento** | Sem capítulos/artigos/formulários compulsórios; blocos jurídicos são opcionais. |
| **Burocracia mínima obrigatória** | Projeto informal não pode ser forçado a prazos, revisores ou aprovações. |
| **Resolução silenciosa de conflitos** | Conflito exige decisão humana registrada, sempre. |
| **Interface decorativa em detrimento de eficiência** | Prioridade: leitura, revisão e decisão rápidas. |

## 2. Não-objetivos do processo de construção

| Non-goal | Por quê |
|---|---|
| **MVP simplificado / piloto funcional como produto** | Estratégia explícita: construir diretamente o produto final; fases são blocos técnicos, não produtos menores. |
| **Arquitetura temporária / editor descartável** | Regra de ouro: nenhuma fase pode exigir refazer o banco ou o editor. |
| **Abertura prematura para associados** | Teste humano só com o sistema integral pronto. |
| **Mecanismos paralelos** | Comentários, sugestões, workspaces e realtime operam sobre o mesmo modelo de blocos/revisões/permissões — nunca sistemas à parte. |
| **Agentes alterando regras centrais sem atualizar docs/** | docs/ é a fonte de verdade; mudança central sem doc é violação. |
| **Inventar respostas para decisões abertas** | Pendências reais ficam marcadas em [decisions.md](decisions.md), não resolvidas por suposição. |

## 3. Fora do escopo inicial (Fase 3 / futuro — não implementar agora)

Registrados para que a arquitetura não os impeça, mas **não fazem parte dos Blocos 1–7**:

- publicação externa em larga escala além do modelo de versão marcada;
- importação de DOCX;
- integração com base de associados (sincronização automática de cadastro);
- dashboard de participação e relatórios avançados;
- comparação entre documentos distintos;
- IA para resumir discussões;
- IA para apontar duplicidades, contradições e referências quebradas em lote;
- integração com assembleias.

## 4. Não-requisitos técnicos

- Suporte offline completo (apenas tolerância a conexão instável no Bloco 7).
- Federação/multi-tenancy para outras organizações além da Mensa Brasil.
- Aplicativos nativos (mobile é web responsiva completa).
- Edição colaborativa em tempo real antes do Bloco 7 (a arquitetura nasce preparada; a funcionalidade chega no seu bloco).
