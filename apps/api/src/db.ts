import knex, { type Knex } from 'knex';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import fs from 'node:fs';
import os from 'node:os';
import { randomUUID } from 'node:crypto';

/*
|--------------------------------------------------------------------------
| Environment Configuration
|--------------------------------------------------------------------------
*/

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..'
);

dotenv.config({
  path: path.join(ROOT, '.env'),
});

/*
|--------------------------------------------------------------------------
| Database Configuration
|--------------------------------------------------------------------------
*/

// Evaluation credentials must never grant access to a real database.
export const evaluationMode = process.env.DEMO_ADMIN_ENABLED === 'true';
if (evaluationMode) {
  if (process.env.NODE_ENV !== 'development')
    throw new Error('Evaluation administrator is prohibited outside development mode.');
  if (process.env.DATABASE_URL?.trim())
    throw new Error('Remove DATABASE_URL before enabling the isolated evaluation administrator.');
  process.env.DATABASE_FILE = ':memory:';
  process.env.STORAGE_DRIVER = 'local';
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'grievance-evaluation-'));
  process.env.UPLOAD_DIR = path.join(temporary, 'uploads');
  process.once('exit', () => { try {fs.rmSync(temporary,{recursive:true,force:true});} catch {} });
  process.env.SMS_PROVIDER = process.env.RENDER === 'true' ? 'disabled' : 'mock';
  process.env.SMS_NOTIFICATIONS_ENABLED = 'false';
  process.env.ADMIN_MFA = 'false';
  process.env.RESEND_API_KEY = '';
  process.env.EMAIL_FROM = '';
  process.env.CLAMAV_HOST = '';
}

const databaseUrl = process.env.DATABASE_URL?.trim();

const databaseClient =
  databaseUrl?.startsWith('mysql://') ||
  databaseUrl?.startsWith('mysql2://')
    ? 'mysql2'
    : 'pg';

const file =
  process.env.DATABASE_FILE ||
  (fs.existsSync(path.join(ROOT, 'apps/api/data/grievance.sqlite')) ? path.join(ROOT, 'apps/api/data/grievance.sqlite') : fs.existsSync(path.join(ROOT, 'apps/api/data/eoffice.sqlite')) ? path.join(ROOT, 'apps/api/data/eoffice.sqlite') : path.join(ROOT, 'apps/api/data/grievance.sqlite'));

if (!databaseUrl && file !== ':memory:') {
  fs.mkdirSync(path.dirname(file), {
    recursive: true,
  });
}

export const db: Knex = knex(
  databaseUrl
    ? {
        client: databaseClient,
        connection: databaseUrl,
        pool: {
          min: 0,
          max: 5,
          acquireTimeoutMillis: 15000,
        },
      }
    : {
        client: 'better-sqlite3',
        connection: {
          filename: file,
        },
        useNullAsDefault: true,
        pool: {
          min: 1,
          max: 1,
        },
      }
);

export const isPostgres =
  !!databaseUrl && databaseClient === 'pg';

export const now = () => new Date().toISOString();

export const uid = () => randomUUID();

/*
|--------------------------------------------------------------------------
| Database Migration
|--------------------------------------------------------------------------
*/

export async function migrate() {
  /*
  |--------------------------------------------------------------------------
  | Users
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('users'))) {
    await db.schema.createTable('users', (t) => {
      t.string('id', 36).primary();
      t.string('name', 160).notNullable();
      t.string('email', 250).unique();
      t.string('phone', 24).unique();
      t.string('password_hash', 300);

      t.string('role', 24)
        .notNullable()
        .defaultTo('STAFF');

      t.string('department_id', 36);

      t.boolean('is_active')
        .notNullable()
        .defaultTo(true);

      t.string('created_by', 36);
      t.string('created_at', 32).notNullable();
      t.string('updated_at', 32).notNullable();
      t.string('last_login_at', 32);
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Master Data
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('lookups'))) {
    await db.schema.createTable('lookups', (t) => {
      t.string('id', 36).primary();
      t.string('kind', 30).notNullable();
      t.string('name', 120).notNullable();
      t.string('description', 300);
      t.string('color', 20);

      t.boolean('is_active')
        .notNullable()
        .defaultTo(true);

      t.integer('sort_order').defaultTo(0);

      t.string('created_at', 32).notNullable();
      t.string('updated_at', 32).notNullable();

      t.unique(['kind', 'name']);
      t.index(['kind', 'is_active']);
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Applicants
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('applicants'))) {
    await db.schema.createTable('applicants', (t) => {
      t.string('id', 36).primary();
      t.string('name', 180).notNullable();
      t.string('email', 250);
      t.string('phone', 24).notNullable().unique();
      t.string('dob', 16);
      t.text('address');
      t.string('state', 80);
      t.string('city', 120);
      t.string('pincode', 12);
      t.string('created_at', 32).notNullable();
      t.string('updated_at', 32).notNullable();
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Counters
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('counters'))) {
    await db.schema.createTable('counters', (t) => {
      t.string('key', 40).primary();

      t.integer('value')
        .notNullable()
        .defaultTo(0);
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Applications
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('applications'))) {
    await db.schema.createTable('applications', (t) => {
      t.string('id', 36).primary();
      t.string('reference', 30).notNullable().unique();

      t.string('direction', 12)
        .notNullable()
        .defaultTo('INWARD');

      t.string('applicant_id', 36).notNullable();
      t.string('subject', 240).notNullable();
      t.text('description');

      t.string('category_id', 36);
      t.string('department_id', 36);
      t.string('type_id', 36);

      t.string('status', 24)
        .notNullable()
        .defaultTo('Received');

      t.string('priority', 12)
        .notNullable()
        .defaultTo('Normal');

      t.string('assigned_to', 36);
      t.string('outward_to', 180);
      t.string('outward_reference', 80);
      t.string('letter_date', 16);
      t.string('due_date', 16);

      t.string('created_by', 36).notNullable();

      t.integer('version')
        .notNullable()
        .defaultTo(1);

      t.boolean('is_archived')
        .notNullable()
        .defaultTo(false);

      t.string('created_at', 32).notNullable();
      t.string('updated_at', 32).notNullable();
      t.string('completed_at', 32);

      t.index(['status', 'direction']);
      t.index('created_at');
      t.index('applicant_id');
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Application Notes
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('notes'))) {
    await db.schema.createTable('notes', (t) => {
      t.string('id', 36).primary();
      t.string('application_id', 36).notNullable();
      t.string('author_id', 36).notNullable();
      t.text('body').notNullable();

      t.boolean('is_deleted').defaultTo(false);

      t.string('created_at', 32).notNullable();
      t.string('updated_at', 32).notNullable();

      t.index('application_id');
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Documents
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('documents'))) {
    await db.schema.createTable('documents', (t) => {
      t.string('id', 36).primary();
      t.string('application_id', 36).notNullable();
      t.string('uploaded_by', 36).notNullable();
      t.string('original_name', 220).notNullable();
      t.string('mime', 90).notNullable();
      t.integer('size').notNullable();
      t.string('storage_key', 500).notNullable();
      t.string('sha256', 64).notNullable();

      t.boolean('is_deleted').defaultTo(false);

      t.string('created_at', 32).notNullable();

      t.index('application_id');
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Audit Logs
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('audit_logs'))) {
    await db.schema.createTable('audit_logs', (t) => {
      t.string('id', 36).primary();
      t.string('actor_id', 36);
      t.string('actor_name', 160).notNullable();
      t.string('actor_role', 24);
      t.string('action', 45).notNullable();
      t.string('entity_type', 40).notNullable();
      t.string('entity_id', 36).notNullable();

      t.text('before_json');
      t.text('after_json');
      t.text('changes_json');

      t.string('ip', 120);
      t.text('user_agent');
      t.string('request_id', 36);
      t.string('created_at', 32).notNullable();

      t.index('created_at');
      t.index(['entity_type', 'entity_id']);
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Authentication Sessions
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('sessions'))) {
    await db.schema.createTable('sessions', (t) => {
      t.string('id', 36).primary();
      t.string('token_hash', 64).unique().notNullable();
      t.string('user_id', 36).notNullable();
      t.string('expires_at', 32).notNullable();
      t.string('revoked_at', 32);
      t.string('created_at', 32).notNullable();
      t.string('ip', 120);

      t.index('user_id');
    });
  }

  /*
  |--------------------------------------------------------------------------
  | OTP Challenges
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('otp_challenges'))) {
    await db.schema.createTable('otp_challenges', (t) => {
      t.string('id', 36).primary();
      t.string('user_id', 36).notNullable();
      t.string('phone', 24).notNullable();
      t.string('digest', 64).notNullable();
      t.string('expires_at', 32).notNullable();

      t.integer('attempts').defaultTo(0);

      t.string('consumed_at', 32);
      t.string('created_at', 32).notNullable();

      t.index('phone');
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Notification Outbox
  |--------------------------------------------------------------------------
  */

  if (!(await db.schema.hasTable('notification_outbox'))) {
    await db.schema.createTable(
      'notification_outbox',
      (t) => {
        t.string('id', 36).primary();
        t.string('application_id', 36);

        t.string('channel', 12)
          .notNullable()
          .defaultTo('SMS');

        t.string('recipient', 24).notNullable();
        t.string('template_key', 60).notNullable();
        t.text('message').notNullable();

        t.string('status', 20)
          .notNullable()
          .defaultTo('draft');

        t.string('provider_id', 140);
        t.text('error');

        t.integer('attempts')
          .notNullable()
          .defaultTo(0);

        t.string('created_by', 36);
        t.string('created_at', 32).notNullable();
        t.string('sent_at', 32);

        t.index('created_at');
      }
    );
  }

  /*
  |--------------------------------------------------------------------------
  | Existing Database Upgrades
  |--------------------------------------------------------------------------
  */

  if (
    !(await db.schema.hasColumn(
      'sessions',
      'last_seen_at'
    ))
  ) {
    await db.schema.alterTable('sessions', (t) => {
      t.string('last_seen_at', 32);
    });
  }

  if (
    !(await db.schema.hasColumn(
      'otp_challenges',
      'purpose'
    ))
  ) {
    await db.schema.alterTable('otp_challenges', (t) => {
      t.string('purpose', 16)
        .notNullable()
        .defaultTo('legacy');
    });
  }

  if (!(await db.schema.hasTable('otp_throttle'))) {
    await db.schema.createTable('otp_throttle', (t) => {
      t.string('key', 50).primary();
      t.string('last_request_at', 32).notNullable();
    });
  }

  if (
    !(await db.schema.hasColumn(
      'notification_outbox',
      'attempted_at'
    ))
  ) {
    await db.schema.alterTable(
      'notification_outbox',
      (t) => {
        t.string('attempted_at', 32);
      }
    );
  }

  /*
  |--------------------------------------------------------------------------
  | Initialize Application Counter
  |--------------------------------------------------------------------------
  */

  await db('counters')
    .insert({
      key: 'application',
      value: 0,
    })
    .onConflict('key')
    .ignore();
}

/*
|--------------------------------------------------------------------------
| Default Master Data
|--------------------------------------------------------------------------
*/

const categories = [
  ['Grievance', '#ef8a61'],
  ['Request', '#6a77f6'],
  ['Suggestion', '#23a785'],
  ['Public Service', '#a479dc'],
  ['Welfare Scheme', '#e8b34e'],
];

const departments = [
  ['Social Justice', '#6e72f1'],
  ['Education', '#37a5ba'],
  ['Healthcare', '#e67385'],
  ['Public Works', '#dbad5d'],
  ['Revenue & Administration', '#9079d6'],
  ['Citizen Services', '#53aa84'],
];

const applicantTypes = [
  ['General', '#63758d'],
  ['Priority', '#ee9850'],
  ['VIP', '#9770cf'],
  ['Senior Citizen', '#40ae98'],
  ['Special Assistance', '#7586ec'],
];

/*
|--------------------------------------------------------------------------
| Initialize Essential Master Data
|--------------------------------------------------------------------------
|
| This function creates essential lookup values only.
| It does not create administrators, staff, applicants,
| applications or fictional records.
|
*/

export async function initializeMasterData() {
  await db.transaction(async (tx) => {
    const groups = [
      ['category', categories],
      ['department', departments],
      ['applicant_type', applicantTypes],
    ] as const;

    for (const [kind, values] of groups) {
      const existing = await tx('lookups')
        .where({ kind })
        .first('id');

      if (existing) {
        continue;
      }

      let sortOrder = 0;

      for (const [name, color] of values) {
        await tx('lookups')
          .insert({
            id: uid(),
            kind,
            name,
            color,
            sort_order: ++sortOrder,
            is_active: true,
            created_at: now(),
            updated_at: now(),
          })
          .onConflict(['kind', 'name'])
          .ignore();
      }
    }
  });
}