'use strict';

const { execFileSync } = require('node:child_process');

// Lista explícita da release: evita que arquivos locais inesperados sejam enviados.
const releasePaths = new Set([
  'ATUALIZA-VERSAO-VALIDADA.BAT',
  'package.json',
  'package-lock.json',
  'contrx-backend/package.json',
  'contrx-backend/package-lock.json',
  'contrx-backend/prisma/migrations/20261202000000_contract_conflict_lookup/migration.sql',
  'contrx-backend/prisma/migrations/20261202000000_contract_conflict_lookup/',
  'contrx-backend/src/contratos/contratos.service.ts',
  'contrx-backend/src/contratos/contratos.service.spec.ts',
  'contrx-backend/src/contratos/dto/criar-contrato.dto.ts',
  'app/admin/page.tsx',
  'app/configuracoes/page.tsx',
  'app/contratos/page.tsx',
  'app/contas-pagar/printing.ts',
  'app/contas-receber/printing.ts',
  'app/relatorio-receber-compartilhado/[hash]/page.tsx',
  'app/vendas/central-relatorios.tsx',
  'app/vendas/page.tsx',
  'components/admin/modals/admin-impersonate-banner.tsx',
  'components/contracts/contract-types.ts',
  'components/layout/app-shell.tsx',
  'app/configuracoes/components/CompanySettingsTab.tsx',
  'components/system-error-reporter.tsx',
  'constants/release-notes.ts',
  'context/AuthContext.tsx',
  'contrx-backend/src/admin/admin.controller.ts',
  'contrx-backend/src/autenticacao/autenticacao.controller.ts',
  'contrx-backend/src/autenticacao/strategies/estrategia-jwt.ts',
  'contrx-backend/src/files/files.service.ts',
  'contrx-backend/src/vendas/dto/criar-venda.dto.ts',
  'contrx-backend/src/vendas/vendas.service.ts',
  'nginx/contrx.conf',
  'services/admin.service.ts',
  'services/api.ts',
  'services/auth.ts',
  'services/contracts.service.ts',
  'services/settings-cache.ts',
  'services/settings.service.ts',
  'services/vendas.service.ts',
  'scripts/stage-release-1.0.27.cjs',
]);

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

const changed = git(['status', '--porcelain=v1', '-z'])
  .split('\0')
  .filter(Boolean)
  .map((entry) => entry.slice(3).replaceAll('\\', '/'));
const unexpected = changed.filter((file) => !releasePaths.has(file));
if (unexpected.length) {
  console.error('Release interrompida. Revise alteracoes fora da lista aprovada:');
  unexpected.forEach((file) => console.error(`  ${file}`));
  process.exit(1);
}
if (!changed.length) process.exit(0);
if (process.argv.includes('--dry-run')) {
  console.log(`Preflight da release 1.0.27 aprovado: ${changed.length} caminhos autorizados.`);
  process.exit(0);
}
git(['add', '--', ...changed]);
console.log(`Arquivos da release 1.0.27 adicionados: ${changed.length}`);
