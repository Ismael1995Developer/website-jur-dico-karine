# Crons de produção

Este documento atende o item OPS-08 de `docs/auditoria/BACKLOG_TECNICO.md`.

Todas as rotas `/api/cron/*` usam o mesmo padrão:

- só aceitam `POST`;
- exigem o header `x-cron-secret` igual a `CRON_SECRET`;
- **respondem 503 quando `CRON_SECRET` não está configurado**.

O `docker-compose.yml` repassa `CRON_SECRET` ao container. O valor fica no `.env` da VPS.

> Estado em 2026-11-10: o agendador **ainda não está configurado** na VPS. Antes de configurar, confira se já existe algo com `crontab -l`, que só faz leitura.

## Rotas e frequência

| Rota                      | O que faz                        | Frequência sugerida | Falha |
| ------------------------- | -------------------------------- | ------------------- | ----- |
| `/api/cron/crm-retention` | Faz o expurgo de retenção do CRM | 1x/dia, 03:00       | 500   |

A rota é idempotente, então repetir uma chamada é seguro.

> Em 2026-12-26 saíram as rotas `/api/cron/agenda-reminders`, `/api/cron/financial-recurrences` e `/api/cron/sij-publications`, junto com os módulos jurídicos do painel (agora no LegisPro). Se alguma delas tiver sido posta no crontab da VPS, apague a linha: a rota passou a responder 404.

## crontab da VPS (horário de São Paulo)

```cron
CRON_TZ=America/Sao_Paulo
BASE=https://karinepaulinoadvocacia.com.br
# O CRON_SECRET vem de um arquivo legível só pelo root, nunca escrito no crontab:
#   /etc/karine/cron.env  →  CRON_SECRET=...
0 3 * * *     . /etc/karine/cron.env && curl -fsS -m 300 -X POST -H "x-cron-secret: $CRON_SECRET" "$BASE/api/cron/crm-retention"         >/dev/null
```

- Com `-fsS`, qualquer resposta diferente de 2xx faz o `curl` sair com erro. Encaminhe esse erro para o alerta descrito no item OBS-02 (e-mail do cron ou monitor).
- **Rollback:** apagar a linha do crontab.
