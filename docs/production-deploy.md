# Deploy de produção (lançamento EUA)

Produção roda **na mesma VPS do QA** (Hostinger `srv1612122`, `72.62.100.188`), em projetos compose próprios. Só os EUA entram no ar:

| Host | O que serve | Porta local | Projeto compose |
|---|---|---|---|
| `edenbowls.com` | loja de produção (depois da virada; antes, a landing) | 4175 | `eden-bowls-prd` |
| `admin.edenbowls.com` | painel de produção | 4176 | `eden-bowls-admin-prd` |
| `api.edenbowls.com` | API de produção | 3100 | `eden-bowls-backend-prd` (`api`, `cron`, `db`) |
| `edenbowls.com.br` | landing (Brasil fora do ar) | — | — |
| `qa.*`, `qa-admin.*`, `qa-api.*` | QA, como hoje | 4173, 4174, 3000 | `eden-bowls`, `eden-bowls-admin`, `eden-bowls-backend` |

O proxy público (Caddy, portas 80/443) é um projeto próprio, `eden-bowls-proxy`, que atende QA e produção. Ele roda a partir do checkout de QA (`/var/www/html/new-application/eden-bowls-backend`), lê `infra/caddy/Caddyfile` e `.env.proxy`, e só o deploy de QA mexe nele: valida o Caddyfile novo e faz `caddy reload`. Um Caddyfile inválido para o deploy e o Caddy continua com a configuração anterior.

O que fica isolado e o que é compartilhado:

- Containers, redes, volumes, banco e `.env` de produção são separados dos de QA. QA caindo não derruba produção.
- Os containers de QA têm limite de memória (MySQL 1 GB, API 768 MB, cron 512 MB). Produção não tem limite.
- Máquina, Docker e Caddy são os mesmos. Reboot, atualização ou restauração de snapshot da VPS atingem os dois ambientes. O backup de produção é por `mysqldump` + volumes, nunca snapshot da VPS.

## Deploy do dia a dia

Nos três repositórios: **Actions → deploy-production → Run workflow** (branch `main`).

1. O job `check` confere que o commit está na `main` e que o CI da `main` passou para ele. O campo `sha` é opcional; vazio publica o último commit da `main`.
2. O job `deploy` espera a aprovação de um revisor do Environment `production`.
3. Backend: faz `mysqldump` do banco de produção em `/var/backups/eden-bowls-prd/` (mantém os 30 últimos), publica o commit, sobe `api` e `cron` e espera `GET /health` em `127.0.0.1:3100`. As migrations rodam no boot da API.
4. Se a API não responder, o deploy mostra os logs e volta o código para o commit anterior. Se uma migration já tinha rodado, o rollback do banco é restaurar o dump (não existe `migrate:revert`).

Publique na ordem **backend → painel → loja** quando a mudança mexer no contrato da API.

## Primeira vez (uma vez só)

### 1. DNS

Na zona de `edenbowls.com`, todos apontando para `72.62.100.188` (e `AAAA` para `2a02:4780:75:2fb6::1` se o apex já tiver `AAAA`):

| Registro | Tipo | Já existe? |
|---|---|---|
| `@` (`edenbowls.com`) | `A` | sim (landing) |
| `www` | `A` ou `CNAME edenbowls.com` | sim |
| `api` | `A` | criar |
| `www.api` | `A` ou `CNAME api.edenbowls.com` | criar |
| `admin` | `A` | criar |
| `www.admin` | `A` ou `CNAME admin.edenbowls.com` | criar |

Cada host atende `http://` e `https://`, com e sem `www`, e termina sempre em `https://` sem `www` (redirect 301): `http://www.api.edenbowls.com` → `https://www.api.edenbowls.com` → `https://api.edenbowls.com`. Use sempre a forma sem `www` em `.env`, Stripe e links. O Caddy só emite o certificado de um nome depois que o DNS dele responder.

### 2. GitHub (nos três repositórios)

- **Settings → Environments → New environment → `production`**.
- **Required reviewers**: quem pode aprovar o deploy.
- **Deployment branches and tags**: só `main`.
- Os secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_PORT` do repositório já valem para o Environment. Para usar outra chave SSH em produção, crie os mesmos nomes dentro do Environment: eles têm prioridade.

### 3. Merge do backend na `main`

O deploy automático de QA, na primeira vez, move o Caddy para o projeto `eden-bowls-proxy` (derruba `eden-bowls-backend-caddy-1` e sobe o novo, com os mesmos volumes de certificado — alguns segundos fora do ar) e passa a rotear `api.` e `admin.`. `edenbowls.com` continua na landing.

Antes do merge, acrescente ao `.env.proxy` do servidor as linhas novas de `.env.proxy.example` (`API_PRD_UPSTREAM`, `FRONTEND_PRD_UPSTREAM`, `ADMIN_PRD_UPSTREAM`, `EDENBOWLS_COM_MODE=landing`). Sem elas valem os mesmos valores, por padrão do compose.

### 4. Checkouts de produção no servidor

```bash
mkdir -p /var/www/html/production && cd /var/www/html/production
for repo in eden-bowls-backend eden-bowls eden-bowls-admin; do
  git clone "$(git -C /var/www/html/new-application/$repo remote get-url origin)" "$repo"
done
# A base GeoIP não está no git e a imagem da API a copia de ./data.
cp /var/www/html/new-application/eden-bowls-backend/data/GeoLite2-Country.mmdb eden-bowls-backend/data/
```

### 5. Arquivos `.env` de produção

- `eden-bowls-backend/.env`: copie `.env.production.example` e preencha. Todo segredo é novo (`openssl rand -hex 32`); não reaproveite nada do QA. Chaves `sk_live_` do Stripe US. `UPS_ENV=production` gera etiquetas e cobranças reais.
- `eden-bowls/.env`: copie o `.env.production.example` da loja (chave `pk_live_` do Stripe US).
- `eden-bowls-admin/.env`: copie o `.env.production.example` do painel.

### 6. Primeiro deploy

Rode `deploy-production` no backend, depois no painel e na loja. Confira:

- `https://api.edenbowls.com/health` e `/readiness` respondem 200.
- Nos logs da API e do cron, cada migration roda num container só.
- `https://admin.edenbowls.com` abre e o login de um e-mail de `ADMIN_EMAILS` funciona.
- `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4175/` no servidor dá 200 (loja ainda fora do domínio).

O banco de produção nasce vazio: catálogo, receitas, planos, textos legais, caixas e configurações de frete precisam ser cadastrados no painel (ou migrados do QA) antes da virada. O build da loja grava no HTML as receitas e os textos legais que a API devolve naquele momento: depois do cadastro, rode `deploy-production` da loja de novo.

### 7. Stripe live

No dashboard da conta US **live**, crie o webhook `https://api.edenbowls.com/stripe/v1/webhook/us` com os 29 eventos de `src/infrastructure/stripe/stripe-webhook-events.js` (não marque "all events"). Ponha o signing secret em `STRIPE_US_WEBHOOK_SECRET` e rode `deploy-production` de novo (ou `docker compose --env-file .env -f docker-compose.production.yml up -d api cron`). Brasil fica com `STRIPE_BR_ENABLED=false` e sem chaves.

### 8. Virada de `edenbowls.com`

No checkout de QA (onde mora o proxy):

```bash
cd /var/www/html/new-application/eden-bowls-backend
sed -i 's/^EDENBOWLS_COM_MODE=.*/EDENBOWLS_COM_MODE=store/' .env.proxy
docker compose --env-file .env.proxy -f docker-compose.proxy.yml run --rm --no-deps caddy \
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose --env-file .env.proxy -f docker-compose.proxy.yml up -d
```

Voltar para a landing é o mesmo com `EDENBOWLS_COM_MODE=landing`.

Depois da virada, faça um pedido real de valor baixo de ponta a ponta (checkout, webhook, invoice, etiqueta UPS) e estorne.

## Backup

O deploy do backend já faz o dump. Agende também um dump diário e o backup dos volumes (`eden-bowls-backend-prd_eden-bowls-recipe-images-prd`, `..._ups-labels-prd`, `..._invoices-prd`, `..._avatars-prd`, `..._pet-photos-prd`, `..._feedback-photos-prd`). Comandos em [production-go-live.md](production-go-live.md#recipe-image-library-backup), trocando o nome do volume.
