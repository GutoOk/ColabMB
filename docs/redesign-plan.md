# Plano de Redesign e Conclusão — ColabMB v0.2

> **Classificação:** registro histórico do ciclo v0.2–v0.4. Não é tarefa ativa.
> Estado operacional atual: [ai/CURRENT.md](ai/CURRENT.md).

> Prompt de execução, em fases e etapas, para elevar o sistema a ferramenta profissional de trabalho em texto: **clean ao extremo, focado no texto, poderoso e dinâmico** — capaz de servir de um bilhete a um livro colaborativo. Público-alvo: pessoas técnicas e capacitadas; é ferramenta de trabalho, não vitrine.

## Princípios do redesign

1. **O texto é a interface.** O documento ocupa o palco: coluna de leitura ampla (~72ch), tipografia serifada de alta qualidade, entrelinha generosa, sem caixas, sem bordas, sem sombras em volta do texto. A página *é* o papel.
2. **Cromo mínimo, densidade informacional máxima.** A interface ao redor é discreta (sans-serif pequena, hairlines, tons de tinta), mas cada pixel informa: contadores, autores, estados — visíveis de relance, nunca gritando.
3. **Colaboração à distância de um hover.** Passar o mouse sobre um bloco revela sutilmente as ações (comentar, sugerir, destacar) na margem esquerda; a margem direita mostra chips permanentes com o que já existe ali (nº de comentários, sugestões, quem). Um clique abre o contexto no painel.
4. **Zero fricção para colaborar.** Selecionar texto → agir. Sugestões podem agrupar várias mudanças antes do envio (cesta). Tudo tem atalho visual.
5. **Estado sempre visível.** Quem comentou, quem sugeriu, o que está pendente — em painéis rápidos, avatares e chips coloridos com semântica fixa (âmbar = precisa de atenção; verde = ok; vermelho = bloqueio).

## Fase A — Fundação visual (design system)

- **A1.** Tipografia: `Source Serif 4` para o corpo do documento; `Inter` para a interface; fallbacks de sistema. Corpo do documento 19px/1.75 por padrão.
- **A2.** Paleta "tinta sobre papel": fundo #fafaf8, texto #1b1b19, cinzas quentes, acento azul-tinta para ações, verde/âmbar/vermelho semânticos discretos. Hairlines (#e9e7e2) no lugar de bordas; sombra apenas em popovers.
- **A3.** Reescrever `styles.css` como design system: tokens, botões (sólido/quiet/ghost), chips, painéis, listas — tudo mais fino, mais denso, mais profissional.
- **A4.** Layout: rail lateral discreto com rótulos de seção; conteúdo sem "cartões" desnecessários; cabeçalhos de página com meta-informação em linha.

## Fase B — O documento como página

- **B1.** Canvas sem moldura: coluna centrada, largura de leitura, o documento parece uma página impressa de qualidade.
- **B2.** **Hover por bloco**: realce sutil de fundo + cluster de ações flutuante na margem esquerda (Comentar · Sugerir · Destacar). Some quando o mouse sai.
- **B3.** **Indicadores de margem direita** por bloco: chips discretos com contagem de comentários e sugestões abertas; cor por tipo; tooltip com autores; clique abre o painel no contexto do bloco.
- **B4.** Painel lateral direito em abas — *Trecho* (comentários e ações do bloco selecionado), *Sugestões* (todas, com autor/estado), *Atividade* — recolhido quando não usado, aberto por clique em chip/seleção.
- **B5.** Bloco protegido: cadeado na margem + fundo levemente distinto; select de proteção (Livre/Orientado/Protegido) no painel para quem pode.

## Fase C — Ferramentas de escrita profissional

- **C1.** Barra de formatação fixa e discreta no topo do documento: **estilos de parágrafo** (Corpo de texto, Nível 1, Nível 2, Nível 3, Citação), **negrito, itálico, sublinhado**, **cor do texto** (paleta restrita), **fonte** (serifada/sem serifa/mono) e **tamanho** por seleção, **lista de tópicos e numerada**, **níveis de recuo** (aumentar/diminuir), desfazer/refazer.
- **C2.** **Zoom de leitura/edição** (90%–150%) + preferências persistidas por usuário (localStorage): tamanho-base e família do documento.
- **C3.** Contagem de palavras e tempo de leitura no rodapé da página.

## Fase D — Colaboração dinâmica

- **D1.** **Cesta de sugestão** (multi-mudanças): "Adicionar e continuar" acumula alterações num rascunho; barra fixa mostra "Sugestão em preparação (n mudanças) — Enviar · Descartar". Cumpre a Camada 3 da especificação pela interface.
- **D2.** Painel de sugestões com avatar do autor, estado colorido, quantidade de itens e reações.
- **D3.** Destaques tipados (controverso, precisa de fonte, boa formulação…) pelo hover do bloco.

## Fase E — Correções e funcionalidades de servidor (migration 6)

- **E1.** Corrigir `projects_owner_id_fkey`: backfill de perfis + `ensure_profile()` no login e no `create_project`.
- **E2.** RPC `set_block_protection` (com auditoria).
- **E3.** Publicação externa: `set_external_publication` (dono; gera slug) + `get_public_version` (anon) + página pública `/publicado/:slug` sem login, sem discussões, sem histórico.
- **E4.** Busca com `unaccent` (acentos em português).
- **E5.** Limpezas: assinaturas de comentário corretas; criador segue o próprio documento.

## Fase F — Verificação e documentação

- **F1.** Build limpo; verificação visual (screenshots das telas-chave).
- **F2.** Atualizar README, decisions.md (D-110 redesign) e memória.
- **F3.** Relatório final com o que mudou e o que permanece pendente (e-mail/digest, DOCX, tempo real Yjs — Bloco 7).

## Fase G — Colaboração dinâmica v0.4 (interatividade máxima)

- **G1. Popover de seleção**: selecionar qualquer texto faz surgir um menu flutuante junto à seleção — *Comentar · Sugerir · Destacar · Copiar referência*. Colaborar sem sair do texto.
- **G2. Referências a trechos**: "Copiar referência" gera link direto para o bloco (`/documentos/:id#b=<bloco>`); abrir um link desses rola até o trecho e o realça. Links colados em comentários viram referências clicáveis ("→ trecho do documento").
- **G3. Propostas visíveis no texto**: clicar no chip ✎ de um bloco abre um cartão flutuante com o **diff de cada mudança proposta ali** (original riscado → proposto em verde), autor e acesso direto à sugestão — a "camada sobre o texto" da especificação, sem trocar de página.
- **G4. Histórico por trecho**: com um bloco selecionado, a aba *Trecho* mostra a linha do tempo daquele bloco (quem mexeu, quando, em qual revisão) — controle de versão na granularidade do parágrafo.
- **G5. Comparação com um clique**: no Histórico, cada snapshot ganha "Comparar com o atual" (não é mais preciso escolher dois).
- **G6. Comentários vivos**: conteúdo com links clicáveis e referências internas renderizadas de forma legível.

## Pendente para versões futuras (registrado, fora deste ciclo)

E-mails e resumo diário; exportação DOCX nativa; edição simultânea em tempo real (CRDT/Yjs); importação DOCX; dashboards de participação; IA (resumos, duplicidades).
