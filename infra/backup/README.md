# Backup e restauração (OPS-01A)

Scripts para o backup manual verificado do PostgreSQL de produção. Não contêm segredos. O backup só conta como backup depois de restaurado com contagens iguais.

| Arquivo           | Onde roda                         | O que faz                                                                  |
| ----------------- | --------------------------------- | -------------------------------------------------------------------------- |
| `backup.sh`       | VPS                               | `pg_dump` cifrado direto (o dump nunca existe em claro), contagens, sha256 |
| `restore-test.sh` | Máquina **sem acesso à produção** | Postgres descartável sem rede, `pg_restore`, compara contagens, mede o RTO |
| `counts.sql`      | Ambos                             | Contagens de conferência (somente `SELECT`)                                |

## Garantias

- `backup.sh` só lê: `pg_dump`, `SELECT` com `default_transaction_read_only=on` e, opcionalmente, `tar` do volume em modo `:ro`.
- `restore-test.sh` cria o próprio container (`--network none`, sem porta publicada) e o remove ao sair. Não recebe, não usa e não aceita a `DATABASE_URL` de produção.
- A VPS guarda só a chave **pública**. A privada fica fora dela, em dois lugares (cofre de senhas e mídia offline).

## Passo a passo

```bash
# 1. Uma vez, fora da VPS: gerar o par de chaves
age-keygen -o chave-privada.txt          # imprime a chave pública (age1...)
# alternativa gpg: gpg --quick-gen-key "backup-karine" rsa3072 encr never

# 2. Na VPS
BACKUP_RECIPIENT=<chave pública> sh infra/backup/backup.sh ./backup-out
# opcional: BACKUP_UPLOADS=1 inclui o volume karine_blog_uploads

# 3. Copiar karine_<data>.* para fora da VPS (máquina do proprietário ou storage cifrado)

# 4. Fora da VPS, restauração de teste
RESTORE_IDENTITY=chave-privada.txt sh infra/backup/restore-test.sh karine_<data>.dump.enc
```

Saída esperada do passo 4: `checksum OK`, `contagens IGUAIS` e o tempo de restauração. Registre data, tamanho, tempo e contagens (sem caminhos secretos) na evidência do runbook.

## Retenção (proposta, a decidir pelo proprietário)

Enquanto for manual: manter os 3 últimos backups validados e um por mês, cifrados, em pelo menos dois destinos (um deles fora do provedor da VPS). Apagar da VPS depois da cópia. A automação com retenção é a OPS-01B.

## O que já foi validado e o que não foi

- Validado (26/10/2026, banco **sintético** em Docker local, 36 migrations, cifra `gpg` assimétrica): backup, restauração, contagens iguais, falha correta com dump adulterado e com contagem divergente.
- **Não validado:** produção real, o tempo de restauração com o volume real (o RTO medido na máquina de teste não vale para a produção), a cifra `age` (mesmo fluxo, `age -r` e `age -d -i`, ainda não exercitada) e o `pg_dump` contra a versão exata do Postgres da VPS.
- Validado em 27/10/2026 (revisão): `pg_dump` que falha agora aborta e descarta o arquivo (sem `pipefail` em `sh`, antes sobrava um cifrado de entrada vazia); erro nas contagens interrompe (`ON_ERROR_STOP`).
