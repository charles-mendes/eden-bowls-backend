const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { parseEnv } = require('../src/config/env');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function parseDotenv(text) {
  const env = {};
  for (const line of text.split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) env[match[1]] = match[2];
  }
  return env;
}

function publishedHostPorts(service) {
  return (service.ports || []).map((port) => String(port).replace(/\$\{[A-Z_]+:-(\d+)\}/, '$1').split(':')[1]);
}

describe('production deploy (US launch on the QA VPS)', () => {
  test('.env.production.example boots in production once its secrets are filled', () => {
    const example = parseDotenv(read('.env.production.example'));
    const blanks = Object.keys(example).filter((key) => example[key] === '');
    const filled = { ...example };
    for (const key of blanks) filled[key] = `${key.toLowerCase()}-value`;
    // Brazil is off: its Stripe keys stay empty and production still boots.
    filled.STRIPE_BR_SECRET_KEY = '';
    filled.STRIPE_BR_WEBHOOK_SECRET = '';

    const env = parseEnv(filled);
    expect(env.EDEN_RUNTIME).toBe('production');
    expect(env.STRIPE_BR_ENABLED).toBe(false);
    expect(env.CORS_ORIGINS).toEqual(['https://edenbowls.com', 'https://admin.edenbowls.com']);
    expect(example.BACKEND_HTTP_PORT).toBe('3100');
  });

  test('production and QA compose projects share no container, volume or host port', () => {
    const qa = yaml.load(read('docker-compose.qa.yml'));
    const prd = yaml.load(read('docker-compose.production.yml'));

    expect(prd.name).toBe('eden-bowls-backend-prd');
    const names = (compose) => Object.values(compose.services).map((s) => s.container_name);
    const volumes = (compose) => Object.keys(compose.volumes);
    const ports = (compose) => Object.values(compose.services).flatMap(publishedHostPorts);

    expect(names(prd).filter((n) => names(qa).includes(n))).toEqual([]);
    expect(volumes(prd).filter((v) => volumes(qa).includes(v))).toEqual([]);
    expect(ports(prd).filter((p) => ports(qa).includes(p))).toEqual([]);
    // Production MySQL is reached only through docker exec.
    expect(prd.services.db.ports).toBeUndefined();
    expect(prd.services.api.environment.MODE).toBe('http');
    expect(prd.services.cron.environment.MODE).toBe('cron');
    expect(prd.services.cron.ports).toBeUndefined();
  });

  test('the proxy is its own project and keeps the certificate volumes', () => {
    const proxy = yaml.load(read('docker-compose.proxy.yml'));
    expect(proxy.name).toBe('eden-bowls-proxy');
    expect(proxy.volumes.caddy_data.name).toBe('eden-bowls-backend_caddy_data');
    expect(proxy.services.caddy.environment.API_PRD_UPSTREAM).toContain('3100');
  });

  test('the Caddyfile routes the production hosts and keeps edenbowls.com on the landing by default', () => {
    const caddy = read('infra/caddy/Caddyfile');
    expect(caddy).toMatch(/^api\.edenbowls\.com \{[\s\S]*?reverse_proxy \{\$API_PRD_UPSTREAM\}/m);
    expect(caddy).toMatch(/^admin\.edenbowls\.com \{[\s\S]*?reverse_proxy \{\$ADMIN_PRD_UPSTREAM\}/m);
    expect(caddy).toContain('import edenbowls_com_{$EDENBOWLS_COM_MODE:landing}');
    expect(caddy).toMatch(/^\(edenbowls_com_landing\) \{/m);
    expect(caddy).toMatch(/^\(edenbowls_com_store\) \{[\s\S]*?reverse_proxy \{\$FRONTEND_PRD_UPSTREAM\}/m);
    // Brazil stays on the coming-soon page.
    expect(caddy).toMatch(/^edenbowls\.com\.br \{[\s\S]*?rewrite @root_index_combr \/index-br\.html/m);
  });

  test.each(['edenbowls.com', 'api.edenbowls.com', 'admin.edenbowls.com'])(
    '%s answers on http and https, with and without www, and ends on https without www',
    (host) => {
      const caddy = read('infra/caddy/Caddyfile');
      const httpRedirect = caddy.match(/^(http:\/\/[^{]+)\{\n\s+@not_acme[^\n]*\n\s+redir @not_acme https:\/\/\{host\}\{uri\} 301/m);
      const httpHosts = httpRedirect[1].split(',').map((h) => h.trim());
      // http:// of both names goes to https:// of the same name.
      expect(httpHosts).toEqual(expect.arrayContaining([`http://${host}`, `http://www.${host}`]));
      // https://www. redirects to the name without www.
      const escaped = host.replace(/\./g, '\\.');
      expect(caddy).toMatch(new RegExp(`^www\\.${escaped} \\{[\\s\\S]*?redir https://${escaped}\\{uri\\} 301`, 'm'));
      // https:// without www is served.
      expect(caddy).toMatch(new RegExp(`^${escaped} \\{`, 'm'));
    }
  );

  test('production deploys only by hand, behind the production environment', () => {
    const workflow = yaml.load(read('.github/workflows/deploy-production.yml'));
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
    expect(workflow.jobs.deploy.environment.name).toBe('production');
    expect(workflow.jobs.deploy.needs).toBe('check');
    const script = workflow.jobs.deploy.steps[0].with.script;
    expect(script).toContain('APP_DIR=/var/www/html/production/eden-bowls-backend');
    expect(script).toContain('mysqldump');
    expect(script.indexOf('mysqldump')).toBeLessThan(script.indexOf('checkout --detach "$DEPLOY_SHA"'));
  });
});
