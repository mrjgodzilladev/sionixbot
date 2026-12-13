// Runner de testes portável: --test-isolation=none só existe no Node 24+
// (ausente em toda a linha 22.x — sondado em 22.18/22.24). Nas linhas sem a
// flag, o isolamento padrão (processo por arquivo) é usado; a suíte foi
// validada nas duas formas.
const { spawnSync } = require('node:child_process');
const major = Number(process.versions.node.split('.')[0]);
const args = major >= 24 ? ['--test-isolation=none', '--test'] : ['--test'];
const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
