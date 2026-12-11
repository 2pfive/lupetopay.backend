// Lance en parallèle tous les microservices du backend (mode dev) avec des logs préfixés.
// Usage : npm run dev:all
import { spawn } from 'node:child_process';

const services = [
    { name: 'auth', workspace: 'auth-service', color: 36 },
    { name: 'app', workspace: 'app-merchant-service', color: 32 },
    { name: 'partner', workspace: 'partener-service', color: 33 },
    { name: 'notif', workspace: 'notification-service', color: 35 },
    { name: 'operator', workspace: 'operator-service', color: 34 },
    { name: 'payment', workspace: 'payment-service', color: 95 },
    { name: 'gateway', workspace: 'api-gateway', color: 92 },
];

const children = [];
const width = Math.max(...services.map((s) => s.name.length));

function pipe(stream, out, tag) {
    let buffer = '';
    stream.on('data', (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) out.write(`${tag} ${line}\n`);
    });
}

for (const { name, workspace, color } of services) {
    const tag = `\x1b[${color}m[${name.padEnd(width)}]\x1b[0m`;
    const child = spawn('npm', ['run', 'dev', `--workspace=${workspace}`], {
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: true,
    });
    pipe(child.stdout, process.stdout, tag);
    pipe(child.stderr, process.stderr, tag);
    child.on('exit', (code) => console.log(`${tag} arrêté (code ${code})`));
    children.push(child);
}

function stopAll() {
    for (const child of children) {
        if (child.exitCode !== null) continue;
        if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F']);
        else child.kill('SIGTERM');
    }
}

process.on('SIGINT', () => { stopAll(); process.exit(0); });
process.on('SIGTERM', () => { stopAll(); process.exit(0); });
