# Reauditoria independente do Fechamento Diário — reserva ausente na Expressa

Revise a especificação atual para verificar o encerramento de uma tentativa da Expressa cuja primeira reserva ficou sem resposta. Dê um veredito sobre a prontidão documental e identifique as garantias que ainda dependem de implementação e homologação.

Leia integralmente `AGENTS.md`, `README.md`, `docs/UX_FECHAMENTO_DIARIO_E_INDICADO_POR.md` e `docs/IMPLEMENTACAO_TECNICA_FECHAMENTO_DIARIO_E_INDICADO_POR.md`. Consulte a seção de reauditoria em `docs/AUDITORIA_PENDENCIAS.md` e confira o código atual da Expressa direta, Pix e carnê. Se acessível, leia o parecer em `C:/Users/Usuario/.codex/attachments/b4523bf9-06c7-478c-92fb-940c43316dc1/Texto colado.txt`. O achado era a recarga com chave local disponível, corpo indisponível e nenhuma reserva visível no servidor.

1. Trace a perda da primeira resposta, a recarga, a consulta sem registro e a ação **Encerrar tentativa**. Confira a autorização por tenant, loja e conta, a independência do corpo original e a persistência do registro terminal antes de liberar nova tentativa.
2. Verifique a aquisição do mesmo bloqueio antes da leitura ou gravação, inclusive sem linha existente. Explore os ordenamentos entre primeira reserva, criação e encerramento. Se a reserva vencer, a tela deve recuperar seu estado. Se a criação vencer, deve abrir a venda original. Se o encerramento vencer, uma reserva ou criação atrasada deve ser recusada. Confira perda da resposta de encerramento, repetição com a mesma chave e descarte posterior do corpo.
3. Confira direta, Pix e carnê. A direta deve recuperar venda e pagamento originais, o Pix deve conciliar a cobrança separadamente e o carnê deve retomar a formalização da venda já criada. Verifique que a regra de indicação nos caminhos da Experimental continua independente desse protocolo.
4. Revalide apenas regressões no envio manual em HTML e nas regras de cobertura. O parecer anterior considerou o contrato documental do envio suficiente, condicionado à homologação de um supervisor real. Preserve a distinção entre prova de encerramento da execução e resultado de entrega.

Classifique o achado como resolvido, parcial ou não resolvido e cite arquivos e linhas. Identifique contradições ou novos riscos com cenário, consequência e correção mínima. Indique o que os testes em homologação precisam demonstrar. Preserve as decisões de negócio aprovadas.

Faça auditoria somente leitura. Preserve as alterações locais e dispense testes, consulta à produção, envio de e-mail, alterações em arquivos, migrations, versões e deploy.
