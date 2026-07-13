// Termos de Uso e Política de Privacidade do ColabMB.
// IMPORTANTE: ao alterar o texto de forma relevante, atualize TERMS_VERSION aqui E
// a configuração `terms_version` no banco (via /admin ou SQL) — todos os usuários
// serão convidados a aceitar novamente no próximo acesso.

export const TERMS_VERSION = '2026-07-13'

export const TERMS_CONTACT = 'augusto.okada@mensa.org.br'

export function TermsSummary() {
  return (
    <ul className="terms-summary">
      <li><strong>Você é responsável pelo que publica.</strong> Projetos, textos, comentários, sugestões e links enviados são de sua autoria e responsabilidade.</li>
      <li><strong>Colaboração é a essência.</strong> O que você publicar em projetos poderá ser lido, comentado, editado e integrado por outros participantes, conforme as regras de cada projeto.</li>
      <li><strong>Privacidade com transparência.</strong> E-mail, perfil, conteúdo e registros técnicos são usados para operar e proteger o serviço; o administrador geral possui acesso técnico, inclusive a dados privados, sujeito a auditoria.</li>
      <li><strong>Nada é apagado fisicamente de imediato.</strong> Exclusões ocultam o conteúdo, preservando histórico e auditoria pelo prazo legal.</li>
      <li><strong>A administração pode moderar.</strong> Contas podem ser suspensas e conteúdos ocultados em caso de violação destes termos.</li>
      <li><strong>Serviço comunitário, sem garantias.</strong> A plataforma é oferecida gratuitamente, "no estado em que se encontra", podendo ser alterada ou descontinuada.</li>
    </ul>
  )
}

export default function TermsBody() {
  return (
    <div className="terms-body">
      <p className="muted small">Versão {TERMS_VERSION}. Este documento reúne os <strong>Termos de Uso</strong> e a <strong>Política de Privacidade</strong> da plataforma ColabMB.</p>

      <h2>Termos de Uso</h2>

      <h3>1. Aceitação</h3>
      <p>O ColabMB é uma plataforma colaborativa independente, voltada à construção coletiva de documentos pela comunidade da Mensa Brasil, mantida sob responsabilidade de Áttila Augusto Okada ("Administração"), sem promessa de vínculo institucional ou finalidade comercial. Ao criar uma conta ou continuar a usar a plataforma, você declara ter lido e aceitado estes Termos e ter tomado ciência da Política de Privacidade. Se não concordar, não utilize a plataforma. O aceite é registrado eletronicamente (usuário, versão, data/hora e navegador) como prova de ciência e adesão contratual; ele não substitui bases legais específicas exigidas pela LGPD.</p>

      <h3>2. O serviço</h3>
      <p>A plataforma permite criar projetos, escrever e revisar documentos em conjunto, propor sugestões, comentar, trocar mensagens e organizar materiais de referência (links). O serviço é fornecido gratuitamente, em caráter experimental, podendo ser modificado, suspenso ou descontinuado a qualquer tempo, no todo ou em parte, sem direito a indenização. Durante períodos de teste, o acesso pode ser estendido temporariamente a contas externas (por exemplo, @gmail.com), e tais acessos podem ser revogados a qualquer momento.</p>

      <h3>3. Cadastro e conta</h3>
      <p>3.1. Você se compromete a fornecer informações verdadeiras e a mantê-las atualizadas.</p>
      <p>3.2. A conta é pessoal e intransferível. Você é responsável por manter a confidencialidade de suas credenciais e por toda atividade realizada com sua conta, devendo comunicar imediatamente a Administração em caso de uso não autorizado.</p>
      <p>3.3. O uso da plataforma exige capacidade civil plena (18 anos ou mais, ou emancipação), ou o consentimento e a supervisão do responsável legal.</p>
      <p>3.4. A Administração pode recusar, suspender ou encerrar cadastros que violem estes termos, sem prejuízo da preservação de registros exigidos por lei.</p>

      <h3>4. Conteúdo dos usuários e licença</h3>
      <p>4.1. Todo conteúdo publicado (projetos, textos, sugestões, comentários, mensagens, links e imagens) é de responsabilidade de quem o publica. A Administração não realiza controle editorial prévio geral e observará o regime legal aplicável a conteúdo de terceiros, notificações e ordens de remoção.</p>
      <p>4.2. Você garante que possui os direitos necessários sobre o que publicar e que o conteúdo não viola direitos de terceiros (autorais, de imagem, de personalidade, segredos, dados pessoais de terceiros sem base legal).</p>
      <p>4.3. Você mantém os direitos que possua sobre seu conteúdo e concede à Administração licença gratuita, não exclusiva, válida enquanto necessária à operação e defesa do serviço, para hospedar, copiar, formatar, indexar, exibir, transmitir, manter cópias de segurança e processar o conteúdo, inclusive por provedores contratados. Aos participantes autorizados do projeto, concede permissão para ler, comentar, sugerir, editar e integrar contribuições conforme as regras do projeto.</p>
      <p>4.4. A licença sobre contribuições já integradas a documentos coletivos permanece na medida necessária para preservar a integridade, o histórico, a autoria, as versões, a auditoria e o uso legítimo da obra coletiva, mesmo após o encerramento da conta.</p>
      <p>4.5. Links cadastrados na área de Anexos apontam para conteúdos de terceiros, pelos quais a plataforma não se responsabiliza.</p>

      <h3>5. Condutas vedadas</h3>
      <p>É proibido usar a plataforma para: (a) publicar conteúdo ilícito, difamatório, discriminatório, ameaçador, assediante, obsceno ou que incite violência; (b) violar direitos de propriedade intelectual ou de personalidade; (c) divulgar dados pessoais de terceiros sem base legal; (d) praticar spam, fraude, engenharia social ou se passar por outra pessoa; (e) tentar burlar mecanismos de segurança, permissões ou limites técnicos; (f) inserir código malicioso ou sobrecarregar deliberadamente a infraestrutura; (g) qualquer uso contrário à legislação brasileira.</p>

      <h3>6. Moderação e sanções</h3>
      <p>6.1. A Administração pode, a seu critério, inclusive preventivamente e sem aviso prévio quando houver risco: ocultar ou remover conteúdo; suspender ou bloquear contas; limitar recursos; preservar evidências; e adotar medidas necessárias à segurança, continuidade, cumprimento legal e proteção da plataforma e de terceiros.</p>
      <p>6.2. Usuários dispõem de ferramentas próprias de convivência (como o bloqueio entre usuários), que não substituem a moderação nem o dever de denunciar abusos à Administração.</p>
      <p>6.3. Remoções por ordem judicial serão cumpridas na forma da lei.</p>

      <h3>7. Propriedade intelectual da plataforma</h3>
      <p>O software, a marca, o leiaute e os elementos visuais da plataforma pertencem aos seus titulares. Estes termos não transferem qualquer direito sobre eles, ressalvado o uso normal do serviço.</p>

      <h3>8. Isenção de garantias e limitação de responsabilidade</h3>
      <p>8.1. A plataforma é fornecida "no estado em que se encontra" e "conforme disponível", sem garantias de disponibilidade contínua, ausência de erros, preservação permanente de dados ou adequação a finalidades específicas. Recomenda-se manter cópias próprias de conteúdos importantes (a plataforma oferece exportação).</p>
      <p>8.2. Na máxima extensão permitida pela legislação brasileira, a Administração e seus colaboradores não respondem por: (a) conteúdo ou conduta de usuários; (b) danos indiretos, lucros cessantes, decisões tomadas com base no conteúdo ou perda de dados; (c) links externos; (d) falhas, atos ou indisponibilidade de provedores terceiros; ou (e) acesso indevido causado por credenciais comprometidas ou conduta do próprio usuário.</p>
      <p>8.3. Nada nestes termos exclui responsabilidades que não possam ser excluídas por lei.</p>

      <h3>9. Indenização</h3>
      <p>Na medida permitida por lei e conforme sua responsabilidade, você deverá ressarcir a Administração e seus colaboradores por prejuízos, condenações e despesas razoáveis decorrentes de conteúdo ilícito que publicar, violação de direitos de terceiros, fraude, abuso do serviço ou descumprimento destes Termos, assegurados contraditório e limites legais.</p>

      <h3>10. Alterações destes termos</h3>
      <p>Estes termos podem ser atualizados. Alterações relevantes serão comunicadas na própria plataforma e exigirão novo aceite para continuidade do uso. A versão vigente e a data ficam sempre disponíveis nesta página.</p>

      <h3>11. Encerramento</h3>
      <p>Você pode solicitar o encerramento da sua conta a qualquer momento pelo canal de contato. O encerramento não apaga automaticamente contribuições já integradas a obras coletivas nem registros cuja manutenção seja exigida por lei (ver Política de Privacidade, seção "Retenção").</p>

      <h3>12. Lei aplicável e foro</h3>
      <p>Aplica-se a legislação da República Federativa do Brasil, em especial a Lei nº 12.965/2014 (Marco Civil da Internet), a Lei nº 13.709/2018 (LGPD) e a Lei nº 9.610/1998 (Direitos Autorais). Fica eleito o foro do domicílio do usuário quando norma de ordem pública assim o exigir; nos demais casos, o foro da comarca de domicílio do responsável pela plataforma.</p>

      <h2>Política de Privacidade (LGPD)</h2>

      <h3>13. Controlador e encarregado</h3>
      <p>O controlador dos dados tratados diretamente pelo ColabMB é Áttila Augusto Okada, responsável pela Administração. Canal de privacidade e exercício de direitos (e do encarregado, quando legalmente exigível): <strong>{TERMS_CONTACT}</strong>.</p>

      <h3>14. Dados tratados e finalidades</h3>
      <p>14.1. <strong>Dados de cadastro</strong>: e-mail, nome de exibição, número de associado (opcional, autodeclarado) e foto (opcional) — para identificação, autenticação e exibição aos demais participantes. O e-mail não é exibido a outros usuários.</p>
      <p>14.2. <strong>Conteúdo produzido</strong>: textos, sugestões, comentários, mensagens privadas, reações, links — para prestação do próprio serviço de colaboração.</p>
      <p>14.3. <strong>Registros de uso e auditoria</strong>: histórico de ações relevantes (criação, edição, integração, publicação, moderação), datas e identificadores — para segurança, prevenção de fraudes, resolução de disputas sobre autoria e cumprimento de obrigações legais.</p>
      <p>14.4. <strong>Registros de acesso</strong> (endereço IP, data e hora), mantidos pela infraestrutura, conforme o dever legal do art. 15 do Marco Civil da Internet.</p>
      <p>14.5. <strong>Registro do aceite destes termos</strong>: versão, data/hora e navegador — como prova de ciência e adesão contratual.</p>
      <p>14.6. <strong>Dados administrativos e privados</strong>: o administrador geral possui acesso técnico a dados de conta, auditoria, mensagens privadas, bloqueios, notificações e demais registros armazenados, para administração, suporte, segurança, apuração de abuso, defesa de direitos e cumprimento legal. Consultas administrativas sensíveis são restritas e registradas.</p>

      <h3>15. Bases legais</h3>
      <p>O tratamento apoia-se: na <em>execução do contrato</em> (art. 7º, V, LGPD) para operar o serviço solicitado; no <em>cumprimento de obrigação legal</em> (art. 7º, II) para guarda de registros; no <em>legítimo interesse</em> (art. 7º, IX) para segurança, auditoria e melhoria do serviço; e no <em>consentimento</em> (art. 7º, I) para dados opcionais, como a foto de perfil.</p>

      <h3>16. Compartilhamento e transferência internacional</h3>
      <p>16.1. Dados pessoais <strong>não são vendidos</strong> nem compartilhados com terceiros para fins comerciais ou publicitários.</p>
      <p>16.2. A plataforma utiliza provedores de infraestrutura (atualmente Supabase e serviços associados de hospedagem, autenticação e e-mail), que podem processar dados fora do Brasil. A Administração buscará utilizar mecanismos de transferência internacional admitidos pela LGPD e pela regulamentação aplicável, sem garantir localização exclusivamente nacional.</p>
      <p>16.3. Dados podem ser fornecidos a autoridades mediante obrigação legal ou ordem judicial.</p>
      <p>16.4. Dentro da plataforma, a visibilidade do conteúdo segue as regras de cada projeto (privado, compartilhado ou público interno) e as permissões configuradas — o próprio sistema aplica essas regras em nível de banco de dados.</p>

      <h3>17. Retenção e exclusão</h3>
      <p>17.1. Os dados são mantidos enquanto a conta existir e pelo prazo necessário às finalidades e obrigações legais (registros de acesso: mínimo de 6 meses, art. 15 do Marco Civil; registros de auditoria e aceites: enquanto necessários à comprovação).</p>
      <p>17.2. Por desenho, exclusões na plataforma são lógicas ("soft delete"): o conteúdo deixa de ser exibido, mas o registro é preservado para fins de histórico, auditoria e segurança, com acesso restrito.</p>
      <p>17.3. Contribuições integradas a documentos coletivos podem ser mantidas após o encerramento da conta para preservar a obra, autoria, contexto, segurança e exercício regular de direitos, observadas as bases legais aplicáveis.</p>
      <p>17.4. Solicitações de eliminação serão atendidas na medida permitida pela LGPD, ressalvadas as hipóteses de conservação do art. 16.</p>

      <h3>18. Direitos do titular (art. 18, LGPD)</h3>
      <p>Você pode exercer os direitos previstos na LGPD, incluindo confirmação, acesso, correção, informação, oposição e, quando cabível, anonimização, bloqueio, eliminação, portabilidade e revogação de consentimento. Solicitações podem exigir confirmação de identidade e serão atendidas nos prazos e limites legais pelo canal <strong>{TERMS_CONTACT}</strong>. Também é possível peticionar à Autoridade Nacional de Proteção de Dados (ANPD).</p>

      <h3>19. Segurança</h3>
      <p>São adotadas medidas técnicas proporcionais, como controle de acesso por linha, menor privilégio, criptografia em trânsito e auditoria. Nenhum sistema é infalível. Incidentes confirmados que possam acarretar risco ou dano relevante serão avaliados e comunicados aos titulares e à ANPD nos casos e prazos exigidos pela regulamentação aplicável.</p>

      <h3>20. Cookies e armazenamento local</h3>
      <p>A plataforma utiliza apenas armazenamento local essencial: manutenção da sessão autenticada e preferências de interface. Não há cookies de publicidade nem rastreamento de terceiros.</p>
    </div>
  )
}
