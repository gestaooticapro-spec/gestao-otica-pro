# Dados de demonstração — Grupo Discovery

Criados em 07/12/2026 no banco configurado pelo projeto. Os IDs dos cadastros
iniciais estão em [DADOS_TESTE_GRUPO_DISCOVERY.json](DADOS_TESTE_GRUPO_DISCOVERY.json).

- Tenant **Grupo Discovery** e loja **Descovery 1** são a estrutura permanente.
- Os cadastros fictícios identificados por **TESTE DISCOVERY** incluem um
  funcionário gerente, dois fornecedores, um oftalmologista, quatro clientes e
  28 produtos: quatro de cada tipo, como na preparação inicial da Lune.
- Produtos com controle de estoque começam com 10 unidades. Preços, custos e
  marca são fictícios. Os clientes fictícios não têm telefone nem documento.
- **Consumidor Final** é um cadastro compartilhado para a venda expressa; revise
  seu uso antes de considerar sua remoção.
- Venda rápida, carnê e pós-venda foram habilitados; fiscal, tabelas globais e
  análise pré-venda foram desabilitados. A configuração pode mudar depois.
- Não foram criados usuários de autenticação, vendas, ordens de serviço,
  pagamentos, lançamentos diários, canal WhatsApp ou dados fiscais.

## Ao encerrar o teste

O inventário contém apenas os cadastros iniciais. Antes de remover dados,
verifique as referências e quaisquer operações criadas durante os testes.
Exclusões podem ser bloqueadas ou afetar históricos. Não remova dados reais nem
execute uma exclusão genérica por loja ou tenant. Preserve a tenant e a loja e
revise os módulos e cadastros necessários à operação real.
