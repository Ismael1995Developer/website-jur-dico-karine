# STORAGE — Interno + Google Drive

> Fase 1K. Proposta de arquitetura — nenhuma integração implementada.

## 1. Estado atual (o que já existe e pode ser reaproveitado)

- Upload de imagem de blog: `src/app/api/painel/upload/route.ts` — grava em `BLOG_UPLOAD_DIR`/`public/uploads`, validação de MIME/tamanho já presente (migrado para `requireStaff` na Fase 2 desta base).
- Importação em massa: `src/lib/dados/storage.ts` — área privada fora de `public/`, com expurgo automático (~24h) via `DataImportBatch.storagePath`.
- Documentos gerados: `GeneratedDocument.content` é salvo como texto no próprio banco (não é um arquivo em disco) — não passa pelo `StorageProvider` proposto abaixo, é um caso à parte.
- Google OAuth **já real e funcional** neste projeto para Google Calendar (`src/lib/integracoes/google.ts`) — a integração com Google Drive reaproveita o MESMO padrão de credenciais/OAuth, não um mecanismo novo.

## 2. `StorageProvider` — abstração proposta

```ts
// src/lib/storage/provider.ts (proposta — não implementado)
interface StorageProvider {
  upload(tenantId: number, file: Buffer, meta: FileMeta): Promise<StoredFile>;
  getUrl(tenantId: number, fileId: string): Promise<string>; // URL assinada/temporária, nunca pública direta para arquivo de cliente
  delete(tenantId: number, fileId: string): Promise<void>;
  getUsageBytes(tenantId: number): Promise<number>;
}
```

Implementações:

- `InternalStorage` — disco/volume da própria VPS (o que já existe hoje, generalizado atrás da interface).
- `GoogleDriveStorage` — usa a conta Google conectada pelo TENANT (não uma conta da LeadForge) — cada escritório guarda seus próprios documentos jurídicos no PRÓPRIO Drive, reduzindo o storage que o LegisPro precisa provisionar.

## 3. Por que Google Drive por tenant (não um Drive único da LeadForge)

- **LGPD/confidencialidade**: documentos jurídicos de um escritório não deveriam trafegar por uma conta compartilhada entre tenants — cada tenant conecta a própria conta, o LegisPro nunca vê o conteúdo do arquivo, só a referência (`fileId`/URL).
- **Custo**: reduz a necessidade de o LegisPro pagar por storage próprio proporcional ao crescimento de clientes.
- **Revogação**: se o tenant desconectar o Drive, o LegisPro precisa continuar funcionando com `InternalStorage` para uploads novos (fallback), sem perder o que já estava lá (só perde acesso a ele até reconectar).

## 4. Fluxo de conexão (reaproveitando o padrão OAuth já existente)

```
Escritório → Configurações → "Conectar Google Drive"
  ↓ mesmo fluxo de OAuth já usado para Google Calendar (consentimento, callback,
    tokens armazenados via o mesmo padrão de Setting/criptografia já existente
    em src/lib/integracoes/crypto.ts — reaproveitado, não duplicado)
  ↓ token de Drive armazenado por TENANT (não por usuário individual)
  ↓ uploads passam a ir para GoogleDriveStorage; revogação volta para InternalStorage
```

## 5. Franquia e cobrança de excedente

```prisma
// Consumo medido como TenantEntitlement (ver RBAC_E_ENTITLEMENTS.md):
// featureKey = "storage", kind = "CONSUMPTION", limit = <GB do plano>, usage = <GB usados>
```

- Cada plano inclui X GB (`InternalStorage` — o Drive do tenant, quando conectado, NÃO conta contra a franquia, é armazenamento do próprio escritório).
- Dashboard de uso: reaproveita o padrão de indicador com drill-down já definido em `ARQUITETURA_LEGISPRO.md` — "você usou 3.2 GB de 5 GB" deve abrir a lista de arquivos que compõem esse total.
- Ultrapassou a franquia: duas opções de produto, não decididas nesta fase — bloquear novos uploads (`InternalStorage` recusa) ou oferecer pacote adicional (`TenantEntitlement` com `limit` maior, cobrado como add-on em `BILLING_MERCADO_PAGO.md`). Recomendação: bloquear com aviso claro, nunca cobrar silenciosamente sem confirmação do escritório.

## 6. Segurança de arquivo (reaproveita o que a auditoria já cobrou)

A auditoria técnica (`docs/AUDITORIA_TECNICA_SISTEMA.md`) já registrou como risco: "upload público aceita o MIME declarado pelo cliente, sem verificação de magic bytes". Qualquer `StorageProvider` novo herda essa mesma exigência de correção (fora do escopo desta fase, mas não pode ser esquecida ao generalizar o upload): validar o conteúdo real do arquivo, não só a extensão/`Content-Type` informado pelo navegador.

## 7. O que esta fase NÃO faz

- Não implementa `StorageProvider`/`GoogleDriveStorage` (é código de fase futura, Fase 5 do `PLANO_MESTRE_LEGISPRO.md`).
- Não define o valor exato da franquia por plano (decisão comercial).
- Não corrige a validação de magic bytes do upload atual (item de segurança separado, não introduzido por esta fase).
