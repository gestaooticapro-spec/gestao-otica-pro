# API Externa de Vendas — MB Optical v1 (Somente Leitura)

Contrato técnico para integração de sistemas externos (RH, comissões, metas e BI) com leitura de vendas, lojas e vendedores por tenant.

## Segurança e escopo

- **Somente leitura (`GET`)**: não há endpoints de criação, alteração ou exclusão.
- **Autenticação**: header obrigatório `Authorization: Bearer <TOKEN>`.
- **Escopo**: `sales:read` (restrito às lojas autorizadas na chave).
- **Armazenamento da chave**: apenas hash SHA-256 em `public.external_api_keys`. Tokens podem ser gerados e revogados em `/admin/integracoes` (`platform_admin`).
- **Rate limit**: `60` requisições por minuto por token (`429 Too Many Requests` + header `Retry-After`).
- **Zero PII**: nenhum nome, CPF, CNPJ, telefone, e-mail ou receita de cliente final é retornado. Em `/sellers`, campos sensíveis (`pin`, comissões) nunca são expostos.
- **Cache**: todas as respostas retornam `Cache-Control: no-store`.

---

## Fuso horário e regras de negócio

- **Fuso horário**: `America/Sao_Paulo` (`-03:00`).
- **Data de competência**: `closed_at` (`vendas.data_fechamento`).
- **Valor líquido**: `total_amount` corresponde a `valor_final` (líquido após descontos, 2 casas decimais).
- **Vendas históricas migradas**: excluídas por padrão (`is_historical_import = false`). Passe `include_historical=true` caso deseje recebê-las; o campo `is_historical_import` sempre vem explícito no JSON.
- **Venda sem vendedor**: quando não há vendedor vinculado, `seller_id` e `seller_name` são sempre retornados como `null` explícito (nunca omitidos).
- **Reconciliação**: prefira sincronização incremental com `updated_since` e faça *upsert* idempotente por `order_number`, sem remover registros ausentes.

---

## Endpoints

### 1. Listar lojas autorizadas

```http
GET /api/external/v1/stores
```

Parâmetros opcionais:
- `include_historical` (`true|false`, padrão `false`): considera vendas históricas no cálculo de `earliest_closed_at`.

Resposta:
```json
{
  "meta": {
    "timezone": "America/Sao_Paulo",
    "include_historical": false,
    "total": 2,
    "generated_at": "2026-12-28T22:00:00-03:00"
  },
  "data": [
    {
      "store_id": 1,
      "store_name": "Ótica Ocular — Matriz",
      "earliest_closed_at": "2025-01-03T10:15:22-03:00"
    }
  ]
}
```

### 2. Listar vendedores

```http
GET /api/external/v1/sellers
```

Parâmetros opcionais:
- `store_id`: inteiro positivo (precisa estar autorizado no token).
- `include_inactive` (`true|false`, padrão `true`): inclui vendedores inativos para preservar histórico de vendas antigas.

Resposta:
```json
{
  "meta": {
    "store_ids": [1, 2],
    "include_inactive": true,
    "total": 1,
    "generated_at": "2026-12-28T22:00:00-03:00"
  },
  "data": [
    {
      "seller_id": 12,
      "store_id": 1,
      "store_name": "Ótica Ocular — Matriz",
      "seller_name": "Maria Silva",
      "role": "vendedor",
      "is_active": true
    }
  ]
}
```

### 3. Listar vendas

```http
GET /api/external/v1/sales
```

Aceita **um** dos dois modos de filtro (não misture `updated_since` com `from`/`to`):

#### Modo A — Carga por janela de datas (`from` e `to`)
- `from` e `to`: obrigatórios, formato `YYYY-MM-DD`, em `America/Sao_Paulo`.
- Intervalo máximo: **90 dias inclusivos** por chamada.
- `include_non_closed` (`true|false`, padrão `false`): quando `false`, retorna apenas `status = "Fechada"` filtradas por `data_fechamento`. Quando `true`, inclui também `Cancelada`, `Devolvida` e `Em Aberto` (para `Em Aberto` sem `data_fechamento`, usa `created_at` dentro da janela).

#### Modo B — Sincronização incremental (`updated_since`)
- `updated_since`: timestamp ISO 8601 com fuso horário explícito (`Z` ou `±HH:MM`, ex.: `2026-12-28T03:00:00-03:00`).
- Retorna **todos os status** (`Fechada`, `Cancelada`, `Devolvida`, `Em Aberto`) atualizados a partir desse instante (`updated_at >= updated_since`), permitindo *upsert* idempotente por `order_number`.

#### Parâmetros comuns
- `store_id`: inteiro positivo (opcional; deve pertencer às lojas autorizadas).
- `include_historical` (`true|false`, padrão `false`).
- `page`: inteiro >= 1 (padrão `1`).
- `page_size`: inteiro entre `1` e `500` (padrão `200`).

Resposta:
```json
{
  "meta": {
    "mode": "window",
    "timezone": "America/Sao_Paulo",
    "store_ids": [1, 2],
    "from": "2025-01-01",
    "to": "2025-03-31",
    "include_historical": false,
    "include_non_closed": false,
    "page": 1,
    "page_size": 500,
    "total": 420,
    "total_pages": 1,
    "has_more": false,
    "earliest_closed_at": "2025-01-03T10:15:22-03:00",
    "max_updated_at": "2025-03-31T18:40:10-03:00",
    "generated_at": "2026-12-28T22:00:00-03:00"
  },
  "data": [
    {
      "order_number": 14502,
      "sale_date": "2025-03-31",
      "closed_at": "2025-03-31T18:10:05-03:00",
      "created_at": "2025-03-31T17:55:00-03:00",
      "updated_at": "2025-03-31T18:10:05-03:00",
      "store_id": 1,
      "store_name": "Ótica Ocular — Matriz",
      "seller_id": 12,
      "seller_name": "Maria Silva",
      "total_amount": 850.5,
      "status": "Fechada",
      "is_historical_import": false
    },
    {
      "order_number": 14503,
      "sale_date": "2025-03-31",
      "closed_at": "2025-03-31T18:40:10-03:00",
      "created_at": "2025-03-31T18:35:00-03:00",
      "updated_at": "2025-03-31T18:40:10-03:00",
      "store_id": 2,
      "store_name": "Ótica Ocular — Filial",
      "seller_id": null,
      "seller_name": null,
      "total_amount": 320,
      "status": "Fechada",
      "is_historical_import": false
    }
  ]
}
```

---

## Exemplos `curl`

```bash
export BASE_URL="https://SEU-DOMINIO"
export TOKEN="mbo_live_..."

# 1. Lojas e data mais antiga disponível
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL/api/external/v1/stores"

# 2. Vendedores (ativos e inativos)
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL/api/external/v1/sellers?include_inactive=true"

# 3. Carga retroativa inicial (01/01/2025 em diante, em blocos de até 90 dias)
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL/api/external/v1/sales?from=2025-01-01&to=2025-03-31&page=1&page_size=500"

# 4. Sincronização incremental diária (3h–5h AM)
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL/api/external/v1/sales?updated_since=2026-12-28T03:00:00-03:00&page=1&page_size=500"
```

## Códigos HTTP

| Status | Significado |
| --- | --- |
| `200` | Sucesso |
| `400` | Parâmetros inválidos (datas, fuso ausente em `updated_since`, janela > 90 dias, `page_size` > 500) |
| `401` | Token ausente, inválido ou revogado |
| `403` | Token sem escopo ou tentativa de acessar `store_id` não autorizado |
| `429` | Limite de 60 req/min excedido (ver header `Retry-After`) |
| `500` | Erro interno ao consultar dados |

## Implantação (Supabase)

Antes de emitir tokens em `/admin/integracoes`, aplique a migration:

- `supabase/migrations/20261228220000_external_sales_api.sql`

Ela cria `vendas.updated_at` (com backfill e trigger `trg_vendas_set_updated_at`), os índices de consulta e a tabela `public.external_api_keys` com RLS habilitado (acesso restrito ao `service_role`).
