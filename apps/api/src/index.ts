import 'dotenv/config';
import { app } from './app.js';
import { db, migrate, seedDemo } from './db.js';
import { dispatchSms } from './sms.js';
import {
  migrateGuardian,
  seedGuardian,
} from './guardianDb.js';

const port = Number(process.env.PORT) || 4000;

const host =
  process.env.RENDER === 'true'
    ? '0.0.0.0'
    : process.env.TEMPORARY_DEMO === 'true'
      ? '127.0.0.1'
      : '0.0.0.0';

async function main() {
  if (
    process.env.TEMPORARY_DEMO === 'true' &&
    (
      process.env.NODE_ENV !== 'development' ||
      process.env.DATABASE_URL ||
      !process.env.DATABASE_FILE ||
      !process.env.UPLOAD_DIR ||
      process.env.SEED_DEMO !== 'true' ||
      process.env.SMS_PROVIDER !== 'mock' ||
      process.env.STORAGE_DRIVER !== 'local'
    )
  ) {
    throw new Error(
      'Temporary hosting requires isolated local storage and mock SMS.'
    );
  }

  if (
    process.env.NODE_ENV === 'production' &&
    !process.env.DATABASE_URL
  ) {
    throw new Error(
      'Production requires DATABASE_URL (persistent SQL database).'
    );
  }

  if (process.env.NODE_ENV === 'production') {
    if (
      process.env.SEED_DEMO === 'true' ||
      process.env.SMS_PROVIDER === 'mock'
    ) {
      throw new Error(
        'Demo data and mock SMS are prohibited in production.'
      );
    }

    if (
      !/^(postgres(?:ql)?|mysql2?):\/\//.test(
        process.env.DATABASE_URL || ''
      )
    ) {
      throw new Error(
        'Production requires a persistent PostgreSQL or MySQL connection URL.'
      );
    }

    if (
      (process.env.OTP_PEPPER || '').length < 32 ||
      process.env.OTP_PEPPER?.includes('development')
    ) {
      throw new Error(
        'Set a random production OTP_PEPPER of at least 32 characters.'
      );
    }

    if (
      process.env.SMS_PROVIDER !== 'twilio' ||
      !process.env.TWILIO_ACCOUNT_SID ||
      !process.env.TWILIO_AUTH_TOKEN ||
      !process.env.TWILIO_FROM
    ) {
      throw new Error(
        'Production requires configured SMS for staff and administrator verification.'
      );
    }

    if (!process.env.CLAMAV_HOST) {
      throw new Error(
        'Production requires a private ClamAV attachment scanner.'
      );
    }

    if (
      process.env.STORAGE_DRIVER !== 's3' ||
      !process.env.S3_BUCKET ||
      !process.env.S3_ACCESS_KEY_ID ||
      !process.env.S3_SECRET_ACCESS_KEY
    ) {
      throw new Error(
        'Production requires private persistent object storage.'
      );
    }
  }

  await migrate();
  await migrateGuardian();
  await seedDemo();
  await seedGuardian();

  const server = app.listen(port, host, () => {
    console.log(
      `Public Grievance Portal API ready on ${host}:${port}`
    );
  });

  let processing = false;

  const interval = setInterval(async () => {
    if (
      processing ||
      process.env.SMS_NOTIFICATIONS_ENABLED !== 'true' ||
      !['twilio', 'mock'].includes(
        process.env.SMS_PROVIDER || ''
      )
    ) {
      return;
    }

    processing = true;

    try {
      const queued = await db('notification_outbox')
        .where({ status: 'queued' })
        .orderBy('created_at', 'asc')
        .limit(8);

      for (const item of queued) {
        try {
          await dispatchSms(item.id);
        } catch (e) {
          console.error(
            'SMS dispatch failed',
            item.id,
            (e as Error).message
          );
        }
      }
    } catch (e) {
      console.error('Outbox poll failed', e);
    } finally {
      processing = false;
    }
  }, 20000);

  const maintenance = setInterval(async () => {
    try {
      const cutoff = new Date(
        Date.now() - 86400000
      ).toISOString();

      await db('otp_challenges')
        .where('expires_at', '<', cutoff)
        .delete();

      await db('otp_throttle')
        .where('last_request_at', '<', cutoff)
        .delete();

      await db('sessions')
        .where('expires_at', '<', cutoff)
        .delete();

      await db('notification_outbox')
        .where({ status: 'sending' })
        .where(
          'attempted_at',
          '<',
          new Date(Date.now() - 600000).toISOString()
        )
        .update({
          status: 'needs_review',
          error:
            'Interrupted delivery: review provider records.',
        });
    } catch {
      console.error('Maintenance failed');
    }
  }, 600000);

  const shutdown = async () => {
    clearInterval(interval);
    clearInterval(maintenance);

    server.close();

    await db.destroy();

    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Startup error:', err);
  process.exit(1);
});