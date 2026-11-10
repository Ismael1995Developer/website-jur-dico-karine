# Crons de produção

Este documento atende o item OPS-08 de `docs/auditoria/BACKLOG_TECNICO.md`.

Todas as rotas `/api/cron/*` usam o mesmo padrão:

- só aceitam `POST`;
- exigem o header `x-cron-secret` igual a `CRON_SECRET`;
- **respondem 503 quando `CRON_SECRET` não está configurado**.

O `docker-compose.yml` repassa `CRON_SECRET` ao container. O valor fica no `.env` da VPS.

> Estado em 2026-11-10: o agendador **ainda não está configurado** na VPS. Antes de configurar, confira se já existe algo com `crontab -l`, que só faz leitura.

## Rotas e frequência

| Rota                              | O que faz                              | Frequência sugerida       | Falha                                                                                                            |
| --------------------------------- | -------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/api/cron/agenda-reminders`      | Envia os lembretes de e-mail da Agenda | a cada 15 min             | responde 200 mesmo com falha (o lembrete tem retentativa própria)                                                |
| `/api/cron/crm-retention`         | Faz o expurgo de retenção do CRM       | 1x/dia, 03:00             | 500                                                                                                              |
| `/api/cron/financial-recurrences` | Gera as despesas recorrentes           | 1x/dia, 06:00             | 500 se algum escritório falhar                                                                                   |
| `/api/cron/sij-publications`      | Importa as publicações do SIJ          | **2x/dia, 08:00 e 14:00** | 500 em falha total ou parcial; 200 com `skipped` se já houver uma execução em andamento; 503 sem `SIJ_API_TOKEN` |

As quatro rotas são idempotentes, então repetir uma chamada é seguro.

## crontab da VPS (horário de São Paulo)

```cron
CRON_TZ=America/Sao_Paulo
BASE=https://karinepaulinoadvocacia.com.br
# O CRON_SECRET vem de um arquivo legível só pelo root, nunca escrito no crontab:
#   /etc/karine/cron.env  →  CRON_SECRET=...
*/15 * * * *  . /etc/karine/cron.env && curl -fsS -m 60  -X POST -H "x-cron-secret: $CRON_SECRET" "$BASE/api/cron/agenda-reminders"      >/dev/null
0 3 * * *     . /etc/karine/cron.env && curl -fsS -m 300 -X POST -H "x-cron-secret: $CRON_SECRET" "$BASE/api/cron/crm-retention"         >/dev/null
0 6 * * *     . /etc/karine/cron.env && curl -fsS -m 300 -X POST -H "x-cron-secret: $CRON_SECRET" "$BASE/api/cron/financial-recurrences" >/dev/null
0 8,14 * * *  . /etc/karine/cron.env && curl -fsS -m 300 -X POST -H "x-cron-secret: $CRON_SECRET" "$BASE/api/cron/sij-publications"      >/dev/null
```

- Com `-fsS`, qualquer resposta diferente de 2xx faz o `curl` sair com erro. Encaminhe esse erro para o alerta descrito no item OBS-02 (e-mail do cron ou monitor).
- **Rollback:** apagar a linha do crontab.

## Acompanhamento

- **SIJ:** Configurações → Integrações → SIJ mostra as 10 últimas execuções (tabela `IntegrationSyncRun`). O botão "Sincronizar agora" do Admin chama a mesma rotina do cron.
- **Logs:** cada execução do SIJ grava uma linha `{"event":"SIJ_SYNC",...}` com `console.warn`. Esse nível sobrevive ao build de produção, que remove `console.log`.
