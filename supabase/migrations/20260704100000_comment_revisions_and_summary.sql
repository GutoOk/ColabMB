-- ColabMB — Migration 8: comentários vinculados a revisões + resumo em sugestões
-- docs: comentários registram a revisão do trecho a que se referem; quando o bloco muda,
-- a conversa permanece ligada àquela revisão (leitura), e novos comentários valem para o texto atual.

alter table public.comment_anchors add column if not exists anchored_rev int;
alter table public.change_sets add column if not exists summary text not null default '';
