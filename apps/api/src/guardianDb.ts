import { db } from './db.js';

export async function migrateGuardian() {
  const extra: [string, (t: any) => void][] = [
    ['inward_no', t => t.string('inward_no', 40).unique()],
    ['outward_no', t => t.string('outward_no', 40).unique()],
    ['source_type', t => t.string('source_type', 20).defaultTo('OFFICE')],
    ['external_reference', t => t.string('external_reference', 150)],
    ['preferred_language', t => t.string('preferred_language', 5).defaultTo('en')],
  ];

  for (const [name, fn] of extra) {
    if (!(await db.schema.hasColumn('applications', name))) {
      await db.schema.alterTable('applications', fn);
    }
  }

  if (!(await db.schema.hasTable('citizen_receipts'))) {
    await db.schema.createTable('citizen_receipts', t => {
      t.string('id', 36).primary();
      t.string('application_id', 36).notNullable().unique();
      t.string('token_hash', 64).notNullable().unique();
      t.string('created_at', 32).notNullable();
      t.index('token_hash');
    });
  }

  if (!(await db.schema.hasTable('references'))) {
    await db.schema.createTable('references', t => {
      t.string('id', 36).primary();
      t.string('application_id', 36).notNullable();
      t.string('reference_type', 32).notNullable();
      t.string('person_name', 150).notNullable();
      t.string('designation', 150);
      t.string('reference_number', 100);
      t.string('reference_date', 16);
      t.text('remarks');
      t.string('document_id', 36);
      t.string('created_by', 36).notNullable();
      t.string('created_at', 32).notNullable();
      t.string('updated_at', 32).notNullable();
      t.index('application_id');
      t.index('reference_type');
    });
  }

  if (!(await db.schema.hasTable('file_movements'))) {
    await db.schema.createTable('file_movements', t => {
      t.string('id', 36).primary();
      t.string('application_id', 36).notNullable();
      t.string('from_user_id', 36).notNullable();
      t.string('to_user_id', 36).notNullable();

      t.string('note_type', 18)
        .notNullable()
        .defaultTo('FOR_ACTION');

      t.text('remarks').notNullable();
      t.string('due_date', 16);

      t.string('status', 20)
        .notNullable()
        .defaultTo('PENDING');

      t.string('acknowledged_at', 32);
      t.string('acknowledged_by', 36);
      t.string('acknowledgement_note', 1000);
      t.string('created_at', 32).notNullable();

      t.index('application_id');
      t.index(['to_user_id', 'status']);
    });
  }

  if (!(await db.schema.hasTable('dispatches'))) {
    await db.schema.createTable('dispatches', t => {
      t.string('id', 36).primary();
      t.string('application_id', 36).notNullable();
      t.string('dispatch_no', 48).notNullable().unique();
      t.string('method', 12).notNullable();
      t.string('recipient', 240).notNullable();
      t.string('subject', 240).notNullable();
      t.text('body').notNullable();

      t.string('status', 20)
        .notNullable()
        .defaultTo('DRAFT');

      t.string('outbox_id', 36);
      t.string('sent_at', 32);
      t.string('created_by', 36).notNullable();
      t.string('created_at', 32).notNullable();

      t.index('application_id');
    });
  }

  for (const key of ['inward', 'outward', 'dispatch']) {
    await db('counters')
      .insert({ key, value: 0 })
      .onConflict('key')
      .ignore();
  }
}

export const indiaYear = () =>
  Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
    }).format(new Date())
  );

export const indiaDay = (date: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(date));

export async function allocateNumber(
  tx: any,
  kind: 'inward' | 'outward' | 'dispatch'
) {
  const current = await tx('counters')
    .where({ key: kind })
    .forUpdate()
    .first();

  if (!current) {
    throw new Error(`Counter ${kind} has not been initialized`);
  }

  const nextValue = Number(current.value) + 1;

  await tx('counters')
    .where({ key: kind })
    .update({ value: nextValue });

  const prefix =
    kind === 'inward'
      ? 'IN'
      : kind === 'outward'
        ? 'OUT'
        : 'DSP';

  return `${prefix}-SAT-${indiaYear()}-${String(nextValue).padStart(5, '0')}`;
}