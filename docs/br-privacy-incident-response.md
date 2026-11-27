# Procedimento de resposta a incidentes de dados pessoais — BRSignuDoc

**Minuta operacional para aprovação D02/J01.** Não atribui responsabilidade a uma pessoa ou fornecedor inexistente. O controlador deve designar responsável, substituto, canal monitorado, calendário de prazos e armazenamento restrito do registro antes da produção. O operador avisa o controlador sem demora injustificada e fornece informações necessárias; não comunica em nome dele sem autorização.

## Fluxo de execução

1. Receber relato pelo canal configurado. Gerar identificador interno sem dados pessoais; registrar data/hora UTC da detecção e da ciência pelo controlador, fonte, responsável e estado. Não incluir documentos, chaves, tokens, senhas ou payloads em tickets ou chats.
2. Conter e preservar evidências: suspender envios/integrações afetados, revogar sessões/links/chaves comprometidos, isolar armazenamento, proteger cópias e trilhas; não apagar a evidência nem alterar cadeias de auditoria. Acionar fornecedores envolvidos pelos canais contratuais.
3. Avaliar categorias de dados e titulares, quantidade estimada, alcance, confidencialidade/integridade/disponibilidade, risco ou dano relevante, medidas adotadas e incertezas. Registrar decisão do controlador e justificativa, inclusive para incidentes não comunicados.
4. Se houver risco ou dano relevante, o controlador avalia e realiza comunicação à ANPD e aos titulares conforme RCIS. A regra geral é três dias úteis a partir da ciência do incidente pelo controlador, ressalvados prazos específicos. Não esperar investigação completa para iniciar a avaliação do prazo. Consultar a norma e o procedimento vigente, inclusive hipóteses especiais, complementação, meios de comunicação e comprovação.
5. Recuperar em ambiente isolado; executar revisão de privacidade da restauração, verificar integridade dos documentos, reemitir credenciais e liberar integrações somente após autorização.
6. Encerrar com decisão, evidências, responsáveis e ações corretivas. Manter registro inclusive de incidentes não comunicados pelo prazo mínimo de cinco anos conforme RCIS, ou prazo adicional aplicável. Restringir acesso; separar registro de incidente de dados de documentos e credenciais.
7. Realizar exercício com cenário de envio a destinatário incorreto, exportação indevida, restauração de dados apagados e indisponibilidade. Registrar tempos, lacunas e responsáveis. Não declarar exercício executado antes da evidência.

## Registro restrito (campos mínimos para preenchimento pelo responsável)

- ID, estado, responsável e substituto; ciência/detecção em UTC; prazo e regra aplicável.
- Descrição sem dados desnecessários; categorias de dados e titulares, estimativas, sistemas/fornecedores envolvidos.
- Avaliação de risco, decisão de comunicação e justificativa; datas e referências de comunicação; confirmação de recebimento quando aplicável.
- Contenção, evidência preservada (referência restrita, não cópia de segredos), recuperação, revisão pós-incidente e ações com prazo/responsável.
- Data de registro, prazo de guarda e revisão de acesso.

Não criar um banco de incidentes com dados sensíveis apenas para preencher este requisito. O responsável utiliza o registro restrito existente e registra referências operacionais sem dados pessoais. Nenhuma comunicação automática à ANPD é feita pela aplicação.

## Referências oficiais

- Resolução CD/ANPD nº 15/2024: https://bibliotecadigital.mj.gov.br/bitstream/1/12879/2/RES_ANPD_2024_15.html
- Canal e instruções: https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis
- Transferências internacionais: https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024
