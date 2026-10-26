# CI/CD da VPS — Deploy automático "pull-based" (Watchtower)

Guia **reutilizável** para todos os sites da VPS Hostinger. Documenta o padrão
de deploy e o porquê de ele ser assim.

## Por que NÃO usamos SSH do GitHub para a VPS

A rede da **Hostinger descarta conexões vindas de datacenters** (Azure, onde
rodam os runners do GitHub Actions; também AWS/GCP) **antes de chegarem na
VPS** — é a camada de proteção anti-DDoS deles, que age _acima_ do firewall do
hPanel e do UFW.

Diagnóstico que comprovou isso (2026-06-15):

- `Test-NetConnection` de um IP **residencial** → conecta na porta SSH ✅
- GitHub Actions (IP Azure) → `dial tcp i/o timeout` ❌
- Nos logs do sshd da VPS: **nenhuma** conexão dos IPs do GitHub nos horários
  dos deploys.
- No `kern.log`/UFW: **nenhum** pacote do GitHub registrado (nem bloqueado) na
  porta — ou seja, os pacotes nunca chegaram à VPS.

Conclusão: abrir portas/regras de firewall **não resolve** — o bloqueio é
upstream e fora do nosso controle. A solução é inverter o sentido: **a VPS
puxa** a imagem (conexão de saída, que não é filtrada).

## Como funciona

```
GitHub Actions:  build da imagem  ->  push :latest no Docker Hub
                                              |
VPS (Watchtower):  a cada 120s confere o digest de :latest  ->  mudou?
                                              |
                                   docker pull + recria o container
```

- **Nenhuma porta de entrada** é aberta na VPS. A VPS só faz conexões de
  **saída** ao Docker Hub.
- Um **único Watchtower global** atende todos os sites, em
  `/opt/projects/watchtower/docker-compose.yml`.
- O Watchtower só mexe em containers que tenham a **label**
  `com.centurylinklabs.watchtower.enable=true` (escopo por label). Todos os
  outros containers ficam intocados.
- Atraso típico do deploy: até ~2 min após o push (irrelevante para sites
  institucionais/blog).

## O Watchtower global (já instalado)

Arquivo: `/opt/projects/watchtower/docker-compose.yml` (cópia de referência em
`docs/infra/watchtower-compose.yml`). Pontos importantes:

- `WATCHTOWER_LABEL_ENABLE=true` — só vigia containers com a label.
- `WATCHTOWER_CLEANUP=true` — apaga imagens antigas após atualizar.
- `WATCHTOWER_POLL_INTERVAL=120` — confere a cada 120s.
- `DOCKER_API_VERSION=1.44` — **obrigatório**: o daemon novo da VPS recusa o
  cliente padrão do watchtower (API 1.25). Sem isso o watchtower fica em loop
  de erro `client version 1.25 is too old`.
- Monta `/home/deployer/.docker/config.json:/config.json:ro` — credenciais do
  Docker Hub para puxar imagens **privadas**.

## Como adicionar um NOVO site a este CI/CD (passo a passo)

1. **No GitHub Actions do site**: o workflow deve apenas **buildar e dar push**
   da imagem no Docker Hub com a tag `:latest` (sem nenhum passo de SSH).
   Secrets necessários: só `DOCKERHUB_USERNAME` e `DOCKERHUB_TOKEN`.
   Use `.github/workflows/ci.yml` deste repo (job `build-and-push`) como modelo.

2. **No `docker-compose.yml` do site (na VPS)**: adicione a label ao serviço:

   ```yaml
   services:
     meu_site:
       image: ismaelcodedev/meu-site:latest
       restart: unless-stopped
       labels:
         - "com.centurylinklabs.watchtower.enable=true"
       # ...resto da config (volumes, env, networks)...
   ```

3. **Recrie o container** uma vez para aplicar a label:

   ```bash
   cd /opt/projects/.../meu-site
   docker compose up -d
   ```

4. Pronto. O Watchtower global já vai vigiar esse container. Nada mais a
   configurar — nenhuma porta, nenhum secret de SSH.

> Importante: a imagem precisa usar uma **tag mutável** (ex.: `:latest`). O
> Watchtower detecta quando o _digest_ daquela tag muda no registry. Se o
> compose usar uma tag fixa por SHA, o Watchtower nunca verá mudança.

## Segurança

- Sem portas de entrada novas; o SSH dedicado (porta 49722) foi **removido**.
- Acesso administrativo pessoal continua só pela **porta 22** (proteção SSH da
  Hostinger, que libera IPs residenciais e bloqueia datacenters).
- Nenhum daemon do GitHub roda na VPS; nenhum segredo de SSH fica no GitHub.
- O Watchtower só tem a label como gatilho e as credenciais do Docker Hub
  (read-only) para pull.

## Comandos úteis

```bash
# Ver o que o Watchtower está vigiando / últimas verificações
docker logs watchtower --tail 30

# Forçar uma verificação imediata (sem esperar o intervalo)
docker exec watchtower /watchtower --run-once --label-enable --cleanup

# Conferir se um container está marcado para o Watchtower
docker inspect <container> --format '{{ index .Config.Labels "com.centurylinklabs.watchtower.enable" }}'
```
