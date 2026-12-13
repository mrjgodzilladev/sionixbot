// SionixBot Doctor — diagnóstico offline somente-leitura (npm run doctor).
//
// Invariantes: nunca abre o banco em modo de escrita (nunca migra, nunca
// cria arquivo), nunca conecta ao Discord, nunca inicia bot/Studio, nunca
// imprime valores de segredos. Inspeção concorrente-segura (V4-013-01):
// WAL com conteúdo ou -shm presente = BLOQUEADO sem abrir. Com WAL
// vazio/ausente e sem -shm, lê via immutable=1 comparando fingerprint
// (hash+stat) antes/depois — se qualquer coisa mudar durante a leitura,
// o resultado é descartado como BLOQUEADO. Isso é melhor-esforço honesto:
// só a futura trava single-instance (GOV-014) prova exclusividade.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { resolveDataDir, assessDataDir, statDbFile } = require('./core/data-dir');
const { acquireInstanceLock, lockDbPath, classifyLockError } = require('./core/instance-lock');

// Política de versões (fonte única em core/runtime-policy.js).
const { supportedRuntime: inPolicy } = require('./core/runtime-policy');

// Parse de .env com a MESMA semântica do bot (dotenv.parse é função pura,
// sem side-effects): comentário inline, aspas e '#' dentro de aspas
// comportam-se exatamente como no carregamento real (M2/V4).
function parseDotEnv(content) {
    return require('dotenv').parse(String(content));
}

// Exibição de caminhos sem vazar o layout do usuário ($HOME -> ~).
function disp(p) {
    if (!p) return p;
    const home = os.homedir();
    return home && p.startsWith(home) ? '~' + p.slice(home.length) : p;
}

function humanLabel(status) {
    return { OK: 'OK', AVISO: 'AVISO', ERRO: 'ERRO', NAO_VERIFICADO: 'NÃO VERIFICADO', BLOQUEADO: 'BLOQUEADO' }[status] || status;
}


// --- Proteção de armazenamento: helpers puros (testáveis com fixtures) ---
// Sinal forte = dispositivo /dev/mapper/*crypt* cobrindo o caminho. Nome com
// "crypt" fora de /dev/mapper NÃO é prova; mapper sem indicação de cifra
// também não. Ausência de /proc/mounts = indeterminado (nunca ausência de
// cifra presumida).
function parseMounts(text) {
    return String(text || '').split('\n').map(line => {
        const f = line.trim().split(/\s+/);
        if (f.length < 3) return null;
        return { source: f[0], target: f[1].replace(/\\040/g, ' '), fstype: f[2] };
    }).filter(Boolean);
}

function mountForPath(mounts, realPath) {
    let best = null;
    for (const m of mounts || []) {
        const t = m.target;
        if (realPath === t || realPath.startsWith(t.endsWith('/') ? t : t + '/')) {
            if (!best || t.length > best.target.length) best = m;
        }
    }
    return best;
}

function signalForMount(mount) {
    if (!mount) return 'INDETERMINADO';
    if (/^\/dev\/mapper\//.test(mount.source) && /crypt/i.test(mount.source)) return 'VERIFICADA_NO_ESCOPO';
    if (/^\/dev\/mapper\//.test(mount.source)) return 'DEVICE_MAPPER_SEM_CIFRA';
    return 'SEM_SINAL';
}

function main() {
    const args = process.argv.slice(2);
    const json = args.includes('--json');
    const unknownFlag = args.find(a => a.startsWith('--') && a !== '--json');
    if (unknownFlag) {
        console.error(`Opção desconhecida: ${unknownFlag}. Uso: node dist/doctor.js [raiz-da-instalação] [--json]`);
        process.exitCode = 1;
        return;
    }
    const rootArg = args.find(a => !a.startsWith('--'));
    const root = rootArg ? path.resolve(rootArg) : path.join(__dirname, '..');

    const checks = [];
    const add = (id, name, status, detail, next) => checks.push({ id, name, status, detail, next: next || null });

    // --- runtime (adaptador pode nem carregar em Node incompatível) ---
    let Database = null; let capacityReport = null; let schemaVersion = null; let adapterError = null;
    try {
        ({ Database } = require('./core/sqlite-adapter'));
        ({ capacityReport, schemaVersion } = require('./core/store'));
    } catch (error) {
        adapterError = error;
    }

    // ---------- Check 1: Ambiente ----------
    {
        const parts = [];
        let status = 'OK';
        if (!inPolicy(process.version)) {
            status = 'ERRO';
            parts.push(`SB-RUNTIME-001 — Node.js ${process.version} fora da faixa suportada (use 22.18+, 24.x ou 26.13.1+)`);
        } else {
            parts.push(`Node.js ${process.version} compatível`);
        }
        if (adapterError) {
            status = 'ERRO';
            parts.push(`node:sqlite indisponível: ${adapterError.message}`);
        }
        parts.push(`${os.platform()} ${os.arch()}`);
        add(1, 'Ambiente', status, parts.join('. '),
            status === 'ERRO' ? 'Instale uma versão suportada do Node.js (22.18+, 24 ou 26.13.1+) e tente de novo.' : null);
    }

    // ---------- env efetivo (.env do alvo, sem sobrescrever o processo) ----------
    const envPath = path.join(root, '.env');
    let fileEnv = {};
    let envExists = false;
    let envTooLarge = false;
    let envParseFailed = false;
    try {
        envExists = fs.existsSync(envPath);
        if (envExists && fs.statSync(envPath).size > 1024 * 1024) {
            envTooLarge = true; // não parsear arquivo gigante (teto de leitura)
        } else if (envExists) {
            fileEnv = parseDotEnv(fs.readFileSync(envPath, 'utf8'));
        }
    } catch { envParseFailed = true; /* vira achado explícito no check 2 (nunca engolir em silêncio) */ }
    const env = { ...fileEnv, ...process.env };
    const present = (k) => typeof env[k] === 'string' && env[k].trim() !== '';
    const ID_RE = /^\d{17,20}$/;

    // ---------- Check 2: Configuração ----------
    {
        const problems = [];
        const token = env.DISCORD_TOKEN || '';
        if (!token || token === 'cole_seu_token_aqui') {
            problems.push('DISCORD_TOKEN não configurado (o bot não inicia sem ele)');
        } else {
            problems.push('DISCORD_TOKEN presente (validade só é confirmada na conexão com o Discord)');
        }
        for (const key of ['DISCORD_APPLICATION_ID', 'GUILD_ID']) {
            if (present(key) && !ID_RE.test(env[key].trim())) problems.push(`${key} com formato inválido (IDs do Discord têm 17–20 dígitos)`);
        }
        const studioIssues = [];
        if (env.ENABLE_STUDIO === '1') {
            if (!present('STUDIO_CLIENT_ID')) studioIssues.push('STUDIO_CLIENT_ID ausente');
            if (!present('STUDIO_CLIENT_SECRET')) studioIssues.push('STUDIO_CLIENT_SECRET ausente');
            const origin = env.STUDIO_ORIGIN || '';
            if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin) && !origin.startsWith('https://')) {
                studioIssues.push('STUDIO_ORIGIN deve ser loopback (dev) ou https://');
            }
        }
        const status = envTooLarge || envParseFailed || problems.some(p => p.includes('não configurado') || p.includes('formato inválido')) || studioIssues.length ? 'ERRO' : 'OK';
        const detail = [
            envTooLarge ? 'arquivo .env grande demais para inspeção segura (limite 1 MiB) — verifique o arquivo manualmente' : (envParseFailed ? 'arquivo .env encontrado mas não pôde ser lido/interpretado (dependência dotenv ausente ou arquivo ilegível)' : (envExists ? 'arquivo .env encontrado' : 'arquivo .env não encontrado na raiz')),
            ...problems,
            ...(studioIssues.length ? [`Studio: ${studioIssues.join('; ')}`] : []),
        ].join('. ');
        add(2, 'Configuração', status, detail,
            status === 'ERRO' ? 'Copie .env.example para .env e preencha as variáveis marcadas. Nunca compartilhe o token.' : null);
    }

    // ---------- Check 3: Diretório de dados ----------
    const resolved = resolveDataDir(env, root);
    const defaultDb = path.join(root, 'data', 'sionix.db');
    let dataDir = null; let targetDb = null;
    if (resolved.error) {
        add(3, 'Diretório de dados', 'ERRO', resolved.error + '.', 'Corrija DATA_DIR no .env/ambiente e rode o Doctor de novo — o bot não iniciaria assim.');
    } else {
        dataDir = resolved.dir;
        targetDb = path.join(dataDir, 'sionix.db');
        const issues = [];
        let status = 'OK';
        let stat = null;
        try { stat = fs.lstatSync(dataDir); } catch { stat = null; }
        if (!stat) {
            status = 'ERRO';
            issues.push(`diretório de dados não existe (${disp(dataDir)})`);
        } else if (stat.isSymbolicLink()) {
            status = 'AVISO';
            issues.push('diretório é um link simbólico (volume montado é legítimo; permissões não são ajustadas automaticamente)');
        } else if (!stat.isDirectory()) {
            status = 'ERRO';
            issues.push('o caminho existe mas não é um diretório');
        } else if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) {
            status = 'AVISO';
            issues.push('permissões do diretório mais abertas que o ideal (o bot ajusta para 0700 ao iniciar)');
        }
        const assess = assessDataDir({
            dir: dataDir, explicit: resolved.explicit,
            allowEmpty: env.SIONIX_ALLOW_EMPTY_DATA_DIR === '1',
            defaultDbPath: defaultDb, statDb: statDbFile,
        });
        if (assess.action === 'refuse') {
            status = 'ERRO';
            issues.push(`DATA_DIR sem banco mas existe banco em ${disp(defaultDb)} — o bot recusaria iniciar (revise DATA_DIR/volume ou defina SIONIX_ALLOW_EMPTY_DATA_DIR=1)`);
        }
        const source = resolved.explicit ? 'DATA_DIR explícito' : 'padrão histórico (<raiz>/data)';
        const dbNote = statDbFile(targetDb).exists ? 'banco localizado' : 'banco NÃO localizado neste caminho';
        if (!statDbFile(targetDb).exists && assess.action !== 'refuse') status = status === 'OK' ? 'AVISO' : status;
        add(3, 'Diretório de dados', status,
            `caminho resolvido: ${disp(dataDir)} (${source}). ${dbNote}.${issues.length ? ' ' + issues.join('. ') + '.' : ''}`,
            status === 'ERRO' ? 'Confira DATA_DIR e se o volume persistente da hospedagem está montado neste caminho.' : null);
    }

    // ---------- Check 4: Banco SQLite (somente leitura; WAL ativo = BLOQUEADO) ----------
    if (!targetDb) {
        add(4, 'Banco SQLite', 'BLOQUEADO', 'sem diretório de dados válido para inspecionar.', 'Corrija o check 3 e rode o Doctor de novo.');
    } else if (adapterError || !Database) {
        add(4, 'Banco SQLite', 'BLOQUEADO', 'runtime incompatível (check 1) — banco não inspecionado.', 'Atualize o Node.js para uma versão suportada.');
    } else if (!statDbFile(targetDb).exists) {
        add(4, 'Banco SQLite', 'ERRO', `banco esperado não encontrado em ${disp(targetDb)}.`, 'Se for instalação nova, inicie o bot uma vez (com DATA_DIR correto). Se havia dados, restaure um backup verificado.');
    } else {
        const fingerprint = (file) => {
            try {
                const st = fs.statSync(file);
                const hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
                return { exists: true, size: st.size, hash };
            } catch { return { exists: false, size: 0, hash: null }; }
        };
        const walBefore = statDbFile(targetDb + '-wal');
        const shmBefore = statDbFile(targetDb + '-shm');
        // Exclusividade cooperativa (GOV-014): se existe arquivo de lock,
        // tentar detê-lo — ocupado = instância ativa (BLOQUEADO sem abrir);
        // livre = adquirimos durante a leitura (liberado no fim).
        let lockHandle = null;
        let lockError = null;
        if (fs.existsSync(lockDbPath(dataDir))) {
            try { lockHandle = acquireInstanceLock(dataDir); } catch (error) { lockError = error; }
        }
        if (lockError) {
            add(4, 'Banco SQLite', 'BLOQUEADO', `não foi possível verificar a exclusividade operacional (${classifyLockError(lockError)}): ${disp(lockError.message)}`, 'Confira permissões do diretório de dados e rode o Doctor de novo.');
        } else if (fs.existsSync(lockDbPath(dataDir)) && !lockHandle) {
            add(4, 'Banco SQLite', 'BLOQUEADO', 'outra instância está utilizando estes dados (SB-LOCK-001): inspeção de integridade recusada enquanto ela estiver ativa.', 'Encerre a outra instância corretamente e rode o Doctor de novo. Os demais checks não acessam o banco.');
        } else if ((walBefore.exists && walBefore.size > 0) || shmBefore.exists) {
            try { lockHandle?.release(); } catch { /* já liberado */ }
            add(4, 'Banco SQLite', 'BLOQUEADO', 'sinais de banco ativo ou encerramento não limpo detectados (WAL com conteúdo e/ou -shm presente): a leitura poderia não refletir um estado consistente.', 'Pare o bot e confirme que encerrou (sem -wal/-shm pendentes) e rode o Doctor de novo. Para inventário sem parar, use `npm run data -- report <arquivo>`.');
        } else {
            let db = null;
            try {
                const before = fingerprint(targetDb);
                const { pathToFileURL } = require('node:url');
                db = new Database(pathToFileURL(targetDb).href + '?immutable=1', { readOnly: true });
                const quick = db.prepare('PRAGMA quick_check(1)').get().quick_check;
                const version = db.prepare('PRAGMA user_version').get().user_version;
                const appId = db.prepare('PRAGMA application_id').get().application_id;
                const cap = capacityReport(db);
                const after = fingerprint(targetDb);
                const walAfter = statDbFile(targetDb + '-wal');
                const shmAfter = statDbFile(targetDb + '-shm');
                const changed = before.hash !== after.hash || before.size !== after.size
                    || (walAfter.exists && walAfter.size > 0) || shmAfter.exists;
                if (changed) {
                    add(4, 'Banco SQLite', 'BLOQUEADO', 'o banco mudou durante a inspeção (arquivo ou WAL/SHM alterados): nenhum resultado é apresentado como conclusão.', 'Pare o bot e rode o Doctor de novo com o banco parado.');
                } else {
                    const overLimit = cap.bytes > 256 * 1024 * 1024;
                    // Sem arquivo de lock não há exclusividade cooperativa provada:
                    // a leitura foi consistente (fingerprint), mas o check é AVISO honesto.
                    const status = quick !== 'ok' || overLimit || version > schemaVersion ? 'ERRO' : (lockHandle ? 'OK' : 'AVISO');
                    const detail = [
                        quick === 'ok' ? 'quick_check ok no arquivo principal (WAL vazio/ausente, sem -shm, arquivo inalterado durante a leitura)' : `quick_check falhou (${quick})`,
                        ...(lockHandle ? ['exclusividade operacional detida durante a leitura'] : ['sem arquivo de lock operacional: integridade lida sem exclusividade comprovada (instalação nunca iniciada com a proteção ou anterior a ela)']),
                        `schema user_version=${version} (suportado até ${schemaVersion})`,
                        `application_id=${appId}`,
                        `tamanho lógico ${cap.bytes} bytes, ${cap.totalRows} linhas`,
                        ...(overLimit ? ['acima do limite de 256 MiB do produto'] : []),
                        ...(version > schemaVersion ? ['schema MAIS NOVO que este código — atualize o código ou restaure um backup compatível'] : []),
                    ].join('. ') + '.';
                    add(4, 'Banco SQLite', status, detail,
                        status === 'ERRO' ? 'Não force a abertura: restaure um backup verificado com `npm run data -- restore`.' : null);
                }
            } catch (error) {
                add(4, 'Banco SQLite', 'ERRO', `não foi possível ler o banco: ${disp(error.message)}`, 'Confira se o arquivo é um banco SQLite válido ou restaure um backup verificado.');
            } finally {
                try { db?.close(); } catch { /* já fechado */ }
                try { lockHandle?.release(); } catch { /* já liberado */ }
            }
        }
    }

    // ---------- Check 5: Permissões e armazenamento ----------
    {
        const issues = [];
        let status = 'OK';
        if (dataDir) {
            try { fs.accessSync(dataDir, fs.constants.R_OK | fs.constants.W_OK); } catch { status = 'ERRO'; issues.push('diretório de dados sem leitura/escrita para este usuário (o bot precisa dos dois: lê o banco e escreve WAL)'); }
            try {
                const st = fs.statfsSync(dataDir);
                const free = Number(st.bavail) * Number(st.bsize);
                if (free < 256 * 1024 * 1024) { status = status === 'OK' ? 'AVISO' : status; issues.push(`espaço livre baixo (${Math.round(free / 1048576)} MiB)`); }
                else issues.push(`espaço livre ≈${Math.round(free / 1073741824)} GiB`);
            } catch { issues.push('espaço livre não detectável neste ambiente'); }
            if (!resolved.explicit) issues.push('sem DATA_DIR explícito: a persistência depende de a pasta do projeto estar em disco/volume persistente');
            if (status === 'OK' && issues.some(i => i.startsWith('sem DATA_DIR'))) status = 'AVISO';
        }
        add(5, 'Permissões e armazenamento', status,
            issues.length ? issues.join('. ') + '.' : 'acesso de leitura ok.',
            status === 'ERRO' ? 'Ajuste as permissões/dono do diretório de dados para o usuário que roda o bot.' : null);
    }

    // ---------- Check 6: Preparação operacional ----------
    {
        const notes = [];
        let status = 'OK';
        let pkgVersion = 'desconhecida';
        try { pkgVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version || pkgVersion; } catch { status = 'ERRO'; notes.push('package.json não legível na raiz'); }
        notes.push(`versão ${pkgVersion}`);
        if (!fs.existsSync(path.join(root, 'dist', 'index.js'))) {
            status = 'ERRO';
            notes.push('código compilado ausente (dist/index.js) — em instalação de desenvolvimento rode `npm run build`; no pacote de produção ele já vem incluído');
        }
        if (!fs.existsSync(path.join(root, 'node_modules', 'discord.js'))) {
            status = 'ERRO';
            notes.push('dependências de produção ausentes (node_modules/discord.js) — rode `npm ci` (produção: `npm ci --omit=dev`)');
        }
        const backupsDir = path.join(root, 'backups');
        try {
            const found = fs.readdirSync(backupsDir).filter(f => f.endsWith('.db')).slice(0, 3);
            notes.push(found.length
                ? `backup(s) localizado(s) em backups/: ${found.join(', ')} (integridade NÃO verificada por este check)`
                : 'nenhum backup localizado em backups/ (existência não é prova de integridade)');
        } catch { notes.push('nenhum backup localizado em backups/'); }
        add(6, 'Preparação operacional', status, notes.join('. ') + '.',
            status === 'ERRO' ? 'Complete a instalação (build/dependências) antes de iniciar o bot.' : null);
    }

    // ---------- Check 7: Proteção de armazenamento (por superfície) ----------
    // Cada domínio de armazenamento é classificado separadamente
    // (GOV-017AC V4-017A-02): OK global somente se TODAS as superfícies
    // avaliadas tiverem sinal verificável; evidência parcial é AVISO com o
    // retrato por superfície — nunca OK presumido por uma única superfície.
    {
        const notes = [];
        let status = 'AVISO';
        if (!dataDir) {
            notes.push('sem diretório de dados válido para avaliar a proteção do volume');
        } else {
            let realDir = path.resolve(dataDir);
            try { realDir = fs.realpathSync(realDir); } catch { /* usa o resolvido */ }
            let mounts = null;
            try { mounts = parseMounts(fs.readFileSync('/proc/mounts', 'utf8')); } catch { mounts = null; }
            const surfaces = [{ name: 'banco (DATA_DIR)', dir: realDir, shown: disp(dataDir) }];
            const outboxEnv = env.AUDIT_OUTBOX_PATH;
            if (outboxEnv) {
                const outboxDir = path.resolve(path.dirname(outboxEnv));
                let outboxReal = outboxDir;
                try { outboxReal = fs.realpathSync(outboxDir); } catch { /* mantém resolvido */ }
                if (outboxReal !== realDir) surfaces.push({ name: 'outbox externa', dir: outboxReal, shown: disp(outboxDir) });
            }
            const backupsDir = path.join(root, 'backups');
            if (fs.existsSync(backupsDir)) {
                let backupsReal = backupsDir;
                try { backupsReal = fs.realpathSync(backupsDir); } catch { /* mantém */ }
                surfaces.push({ name: 'backups', dir: backupsReal, shown: disp(backupsDir) });
            }
            let allVerified = surfaces.length > 0;
            for (const surf of surfaces) {
                const mount = mounts ? mountForPath(mounts, surf.dir) : null;
                const signal = signalForMount(mount);
                if (signal === 'VERIFICADA_NO_ESCOPO') {
                    notes.push(`${surf.name} (${surf.shown}): VERIFICADA NO ESCOPO — dm-crypt em ${disp(mount.target)} (confirme escopo/chaves com \`lsblk\`/\`cryptsetup status\` no host)`);
                } else {
                    allVerified = false;
                    if (signal === 'INDETERMINADO') {
                        notes.push(`${surf.name} (${surf.shown}): NÃO VERIFICADA — nenhum sinal pôde ser determinado neste ambiente (ausência de evidência não é evidência de ausência)`);
                    } else if (signal === 'DEVICE_MAPPER_SEM_CIFRA') {
                        notes.push(`${surf.name} (${surf.shown}): NÃO VERIFICADA — device-mapper sem indicação de cifra em ${disp(mount.target)}`);
                    } else {
                        notes.push(`${surf.name} (${surf.shown}): NÃO VERIFICADA — mount ${mount.fstype} em ${disp(mount.target)} sem sinal de criptografia`);
                    }
                }
            }
            status = allVerified ? 'OK' : 'AVISO';
            if (allVerified && surfaces.length > 1) {
                notes.push('todas as superfícies avaliadas estão sobre volume criptografado; cópias fora desses caminhos (snapshots, exports) não são cobertas por este check');
            }
            notes.push('permissões 0700/0600 não equivalem a criptografia; chaves nunca devem ficar junto do dado protegido');
        }
        add(7, 'Proteção de armazenamento', status, notes.join('. ') + '.',
            'Verifique com as ferramentas do host (`lsblk -o NAME,TYPE,FSTYPE,MOUNTPOINTS`, `cryptsetup status <dispositivo>` no Linux; BitLocker/FileVault nas plataformas respectivas) e documente o resultado — backups devem ser criptografados separadamente.');
    }

    const summary = { OK: 0, AVISO: 0, ERRO: 0, NAO_VERIFICADO: 0, BLOQUEADO: 0 };
    for (const c of checks) summary[c.status] = (summary[c.status] || 0) + 1;
    const exitCode = summary.ERRO > 0 ? 1 : (summary.BLOQUEADO > 0 ? 2 : 0);

    if (json) {
        console.log(JSON.stringify({
            tool: 'sionixbot-doctor', version: (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version; } catch { return null; } })(),
            node: process.version, platform: `${os.platform()} ${os.arch()}`,
            root: disp(root), dataDir: disp(dataDir), checks, summary, exitCode,
        }, null, 2));
    } else {
        console.log('SionixBot Doctor');
        console.log(`Diagnóstico somente leitura de: ${disp(root)}`);
        console.log('');
        for (const c of checks) {
            console.log(`[${humanLabel(c.status)}] ${c.name}: ${c.detail}`);
            if (c.next) console.log(`       Próximo passo: ${c.next}`);
        }
        console.log('');
        if (exitCode === 0) console.log('Nenhum erro encontrado. (Avisos acima não impedem a inicialização.)');
        else if (exitCode === 1) console.log('Erros encontrados: corrija os itens marcados [ERRO] acima antes de iniciar o bot.');
        else console.log('Diagnóstico incompleto ([BLOQUEADO] acima): resolva o bloqueio e rode de novo.');
        console.log('Dados operacionais não foram alterados por este diagnóstico. (O arquivo de lock de coordenação pode ter sido adquirido e liberado só para leitura.)');
    }
    process.exitCode = exitCode;
}

if (require.main === module) main();

module.exports = { inPolicy, parseDotEnv, parseMounts, mountForPath, signalForMount };
