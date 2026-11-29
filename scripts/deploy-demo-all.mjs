import { execSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const cleanCwd = os.tmpdir();
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '01433201b2517ef91a01eedda9781f53';
const env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACCOUNT_ID };
// Ensure Wrangler uses the logged-in OAuth account (cafe-translate) instead of keystay/.env's token
delete env.CLOUDFLARE_API_TOKEN;

function run(cmd, cwd = cleanCwd, input = undefined) {
  return execSync(cmd, {
    cwd,
    env,
    input,
    encoding: 'utf8',
    stdio: input ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
  });
}

function runLive(cmd, cwd = cleanCwd) {
  execSync(cmd, { cwd, env, stdio: 'inherit' });
}

function ensureD1(name) {
  const listOut = run('npx --yes wrangler d1 list --json');
  const dbs = JSON.parse(listOut);
  const existing = dbs.find((d) => d.name === name);
  if (existing) {
    console.log(`✓ D1 exists: ${name} (${existing.uuid})`);
    return existing.uuid;
  }
  console.log(`+ Creating D1: ${name}...`);
  const out = run(`npx --yes wrangler d1 create ${name}`);
  const match = out.match(/"?database_id"?\s*[:=]\s*"([^"]+)"/);
  if (!match) throw new Error(`Could not parse database_id for ${name}:\n${out}`);
  console.log(`✓ Created D1: ${name} (${match[1]})`);
  return match[1];
}

function ensureKV(title) {
  const listOut = run('npx --yes wrangler kv namespace list');
  const list = JSON.parse(listOut);
  const existing = list.find((ns) => ns.title === title);
  if (existing) {
    console.log(`✓ KV exists: ${title} (${existing.id})`);
    return existing.id;
  }
  console.log(`+ Creating KV: ${title}...`);
  const out = run(`npx --yes wrangler kv namespace create ${title}`);
  const match = out.match(/"id":\s*"([^"]+)"/) || out.match(/id\s*=\s*"([^"]+)"/);
  if (!match) throw new Error(`Could not parse KV id for ${title}:\n${out}`);
  console.log(`✓ Created KV: ${title} (${match[1]})`);
  return match[1];
}

function ensureR2(name) {
  try {
    run(`npx --yes wrangler r2 bucket create ${name}`);
    console.log(`✓ Created R2 bucket: ${name}`);
    return true;
  } catch (err) {
    const msg = `${err.stdout || ''} ${err.stderr || ''} ${err.message || ''}`;
    if (msg.includes('already exists') || msg.includes('10004')) {
      console.log(`✓ R2 bucket exists: ${name}`);
      return true;
    }
    if (msg.includes('10042') || msg.includes('enable R2')) {
      console.log(`⚠ R2 not enabled on account yet — skipping R2 binding for Demo (core features work without it)`);
      return false;
    }
    throw err;
  }
}

async function main() {
  console.log(`\n🚀 Provisioning KeyStay Demo stack on Cloudflare Account ${ACCOUNT_ID}...\n`);

  const dbSpecs = [
    { key: 'auth', name: 'db_auth_user_demo', dir: 'services/auth-user', schema: 'services/auth-user/schema.sql', seed: 'scripts/seeds/01_auth_user.sql' },
    { key: 'room', name: 'db_room_demo', dir: 'services/room-inventory', schema: 'services/room-inventory/schema.sql', seed: 'scripts/seeds/02_room.sql' },
    { key: 'reservation', name: 'db_reservation_demo', dir: 'services/reservation', schema: 'services/reservation/schema.sql', seed: 'scripts/seeds/03_reservation.sql' },
    { key: 'housekeeping', name: 'db_housekeeping_demo', dir: 'services/housekeeping', schema: 'services/housekeeping/schema.sql', seed: 'scripts/seeds/04_housekeeping.sql' },
    { key: 'billing', name: 'db_billing_demo', dir: 'services/billing', schema: 'services/billing/schema.sql', seed: 'scripts/seeds/05_billing.sql' },
    { key: 'report', name: 'db_report_demo', dir: 'services/report-analytics', schema: 'services/report-analytics/schema.sql', seed: 'scripts/seeds/06_report.sql' },
  ];

  const dbIds = {};
  for (const spec of dbSpecs) {
    dbIds[spec.key] = ensureD1(spec.name);
  }
  const kvId = ensureKV('keystay-demo-kv');
  const hasR2 = ensureR2('keystay-demo');
  const r2Binding = hasR2 ? { r2_buckets: [{ binding: 'KEYSTAY_ASSETS', bucket_name: 'keystay-demo' }] } : {};

  const configs = {
    'services/auth-user/wrangler.demo.jsonc': {
      $schema: 'node_modules/wrangler/config-schema.json',
      name: 'keystay-demo-auth-user',
      main: 'src/index.ts',
      compatibility_date: '2026-06-21',
      compatibility_flags: ['nodejs_compat'],
      d1_databases: [{ binding: 'DB', database_name: 'db_auth_user_demo', database_id: dbIds.auth }],
      kv_namespaces: [{ binding: 'KV', id: kvId }],
      vars: { ENVIRONMENT: 'production' },
    },
    'services/room-inventory/wrangler.demo.jsonc': {
      $schema: 'node_modules/wrangler/config-schema.json',
      name: 'keystay-demo-room-inventory',
      main: 'src/index.ts',
      compatibility_date: '2026-06-21',
      compatibility_flags: ['nodejs_compat'],
      d1_databases: [{ binding: 'DB', database_name: 'db_room_demo', database_id: dbIds.room }],
      ...r2Binding,
      vars: { ENVIRONMENT: 'production' },
    },
    'services/report-analytics/wrangler.demo.jsonc': {
      $schema: 'node_modules/wrangler/config-schema.json',
      name: 'keystay-demo-report-analytics',
      main: 'src/index.ts',
      compatibility_date: '2026-06-21',
      compatibility_flags: ['nodejs_compat'],
      d1_databases: [{ binding: 'DB', database_name: 'db_report_demo', database_id: dbIds.report }],
      vars: { ENVIRONMENT: 'production' },
    },
    'services/billing/wrangler.demo.jsonc': {
      $schema: 'node_modules/wrangler/config-schema.json',
      name: 'keystay-demo-billing',
      main: 'src/index.ts',
      compatibility_date: '2026-06-21',
      compatibility_flags: ['nodejs_compat'],
      d1_databases: [{ binding: 'DB', database_name: 'db_billing_demo', database_id: dbIds.billing }],
      services: [{ binding: 'REPORT_ANALYTICS_SERVICE', service: 'keystay-demo-report-analytics' }],
      vars: { ENVIRONMENT: 'production' },
    },
    'services/housekeeping/wrangler.demo.jsonc': {
      $schema: 'node_modules/wrangler/config-schema.json',
      name: 'keystay-demo-housekeeping',
      main: 'src/index.ts',
      compatibility_date: '2026-06-21',
      compatibility_flags: ['nodejs_compat'],
      d1_databases: [{ binding: 'DB', database_name: 'db_housekeeping_demo', database_id: dbIds.housekeeping }],
      ...r2Binding,
      services: [
        { binding: 'ROOM_INVENTORY_SERVICE', service: 'keystay-demo-room-inventory' },
        { binding: 'REPORT_ANALYTICS_SERVICE', service: 'keystay-demo-report-analytics' },
      ],
      vars: { ENVIRONMENT: 'production' },
    },
    'services/reservation/wrangler.demo.jsonc': {
      $schema: 'node_modules/wrangler/config-schema.json',
      name: 'keystay-demo-reservation',
      main: 'src/index.ts',
      compatibility_date: '2026-06-21',
      compatibility_flags: ['nodejs_compat'],
      d1_databases: [{ binding: 'DB', database_name: 'db_reservation_demo', database_id: dbIds.reservation }],
      ...r2Binding,
      triggers: { crons: ['0 19 * * *'] },
      services: [
        { binding: 'ROOM_INVENTORY_SERVICE', service: 'keystay-demo-room-inventory' },
        { binding: 'HOUSEKEEPING_SERVICE', service: 'keystay-demo-housekeeping' },
        { binding: 'BILLING_SERVICE', service: 'keystay-demo-billing' },
        { binding: 'REPORT_ANALYTICS_SERVICE', service: 'keystay-demo-report-analytics' },
      ],
      vars: { ENVIRONMENT: 'production' },
    },
    'services/api-gateway/wrangler.demo.jsonc': {
      $schema: 'node_modules/wrangler/config-schema.json',
      name: 'keystay-demo-api-gateway',
      main: 'src/index.ts',
      compatibility_date: '2026-06-21',
      compatibility_flags: ['nodejs_compat'],
      services: [
        { binding: 'AUTH_USER_SERVICE', service: 'keystay-demo-auth-user' },
        { binding: 'ROOM_INVENTORY_SERVICE', service: 'keystay-demo-room-inventory' },
        { binding: 'RESERVATION_SERVICE', service: 'keystay-demo-reservation' },
        { binding: 'HOUSEKEEPING_SERVICE', service: 'keystay-demo-housekeeping' },
        { binding: 'BILLING_SERVICE', service: 'keystay-demo-billing' },
        { binding: 'REPORT_ANALYTICS_SERVICE', service: 'keystay-demo-report-analytics' },
      ],
      ratelimits: [
        { name: 'RATE_LIMITER', namespace_id: '1002', simple: { limit: 120, period: 60 } },
      ],
      ...r2Binding,
      vars: { ENVIRONMENT: 'production' },
    },
  };

  for (const [relPath, cfg] of Object.entries(configs)) {
    fs.writeFileSync(path.join(rootDir, relPath), JSON.stringify(cfg, null, 2) + '\n');
  }
  console.log('✓ Wrote 7 wrangler.demo.jsonc files\n');

  // Migrate & Seed all 6 Demo D1 DBs (run from cleanCwd with absolute paths so wrangler doesn't auto-load keystay/.env)
  for (const spec of dbSpecs) {
    const cfg = path.join(rootDir, `${spec.dir}/wrangler.demo.jsonc`);
    const schemaPath = path.join(rootDir, spec.schema);
    const seedPath = path.join(rootDir, spec.seed);
    console.log(`📦 Migrating ${spec.name}...`);
    runLive(`npx --yes wrangler d1 execute ${spec.name} --remote --config="${cfg}" --file="${schemaPath}" --yes`, cleanCwd);
    console.log(`🌱 Seeding ${spec.name}...`);
    runLive(`npx --yes wrangler d1 execute ${spec.name} --remote --config="${cfg}" --file="${seedPath}" --yes`, cleanCwd);
  }

  // Deploy in dependency order (leaf services first, gateway last)
  const deployOrder = [
    'services/auth-user',
    'services/room-inventory',
    'services/report-analytics',
    'services/billing',
    'services/housekeeping',
    'services/reservation',
    'services/api-gateway',
  ];

  for (const dir of deployOrder) {
    console.log(`🚀 Deploying ${dir}...`);
    runLive('npx --yes wrangler deploy -c wrangler.demo.jsonc', path.join(rootDir, dir));
  }

  // Set shared fresh JWT_SECRET on demo auth-user and demo api-gateway
  const jwtSecret = crypto.randomBytes(32).toString('base64');
  for (const svc of ['keystay-demo-auth-user', 'keystay-demo-api-gateway']) {
    console.log(`🔐 Setting JWT_SECRET on ${svc}...`);
    run(`npx --yes wrangler secret put JWT_SECRET --name ${svc}`, cleanCwd, jwtSecret);
  }

  // Build & deploy demo web frontend
  console.log('🌐 Building & deploying keystay-demo-web...');
  execSync('pnpm --filter @keystay/web build', {
    cwd: rootDir,
    env: {
      ...env,
      VITE_DEMO_MODE: 'true',
      VITE_API_BASE_URL: 'https://keystay-demo-api-gateway.cafe-translate.workers.dev',
    },
    stdio: 'inherit',
  });
  runLive('npx --yes wrangler deploy -c wrangler.demo.jsonc', path.join(rootDir, 'apps/web'));

  console.log('\n🎉 KeyStay Demo stack deployed cleanly!');
  console.log('   Web: https://keystay-demo-web.cafe-translate.workers.dev');
  console.log('   API: https://keystay-demo-api-gateway.cafe-translate.workers.dev\n');
}

main().catch((err) => {
  console.error('❌ Demo deploy failed:', err.message || err);
  process.exit(1);
});
