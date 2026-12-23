import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const entry = path.join(
  root,
  'apps/api/dist/index.js'
);

const frontend = path.join(
  root,
  'apps/web/dist/index.html'
);

if (
  !fs.existsSync(entry) ||
  !fs.existsSync(frontend)
) {
  console.error(
    'First run npm ci and npm run build.'
  );

  process.exit(1);
}

const isRender = process.env.RENDER === 'true';

const port = process.env.PORT || '4000';

const adminEmail =
  process.env.SEED_ADMIN_EMAIL ||
  'demo.admin@grievance.test';

const adminPassword =
  process.env.SEED_ADMIN_PASSWORD ||
  (isRender ? '' : 'Demo@2026!');

if (
  isRender &&
  (
    adminPassword.length < 14 ||
    Buffer.byteLength(adminPassword, 'utf8') > 72
  )
) {
  console.error(
    'Configure a private SEED_ADMIN_PASSWORD of at least 14 characters and at most 72 bytes.'
  );

  process.exit(1);
}

const dir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'grievance-demo-')
);

const child = spawn(
  process.execPath,
  [entry],
  {
    cwd: root,

    stdio: 'inherit',

    env: {
      ...process.env,

      NODE_ENV: 'development',

      PORT: port,

      DATABASE_URL: '',

      DATABASE_FILE: path.join(
        dir,
        'demo.sqlite'
      ),

      UPLOAD_DIR: path.join(
        dir,
        'uploads'
      ),

      TEMPORARY_DEMO: 'true',

      STORAGE_DRIVER: 'local',

      SEED_DEMO: 'true',

      SEED_ADMIN_EMAIL: adminEmail,

      SEED_ADMIN_PASSWORD: adminPassword,

      SMS_PROVIDER: 'mock',

      SMS_NOTIFICATIONS_ENABLED: 'false',

      OTP_PEPPER: randomBytes(32).toString('hex'),

      COOKIE_SECURE: isRender ? 'true' : 'false',

      ADMIN_MFA: 'false',

      CLAMAV_HOST: '',

      RESEND_API_KEY: '',

      EMAIL_FROM: '',
    },
  }
);

console.log(
  `\nPublic Grievance Portal starting on port ${port}`
);

console.log(
  'Temporary hosting - fictional records only.\n'
);

let stopped = false;

function cleanup() {
  if (stopped) return;

  stopped = true;

  try {
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 200,
    });
  } catch {
    console.error(
      'Remove temporary directory manually:',
      dir
    );
  }
}

child.on('error', (err) => {
  console.error(err);

  cleanup();

  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  cleanup();

  process.exitCode = code ?? (signal ? 1 : 0);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    child.kill(sig);
  });
}