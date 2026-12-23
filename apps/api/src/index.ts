import 'dotenv/config';

import { app } from './app.js';
import bcrypt from 'bcryptjs';

import {
  db,
  migrate,
  initializeMasterData,
  evaluationMode, now, uid,
} from './db.js';

import { dispatchSms } from './sms.js';

import { migrateGuardian } from './guardianDb.js';

const port = Number(process.env.PORT) || 4000;

const host =
  process.env.RENDER === 'true' ||
  process.env.NODE_ENV === 'production'
    ? '0.0.0.0'
    : '127.0.0.1';

async function main() {
  /*
  |--------------------------------------------------------------------------
  | Production Configuration Validation
  |--------------------------------------------------------------------------
  */

  if (process.env.NODE_ENV === 'production') {
    if (!process.env.DATABASE_URL) {
      throw new Error(
        'Production requires a persistent DATABASE_URL.'
      );
    }

    if (
      !/^(postgres(?:ql)?|mysql2?):\/\//.test(
        process.env.DATABASE_URL
      )
    ) {
      throw new Error(
        'Production requires PostgreSQL or MySQL.'
      );
    }

    if (
      process.env.SEED_DEMO === 'true' ||
      process.env.SMS_PROVIDER === 'mock'
    ) {
      throw new Error(
        'Demo data and mock SMS are prohibited in production.'
      );
    }

    if (
      (process.env.OTP_PEPPER || '').length < 32 ||
      process.env.OTP_PEPPER?.includes('development')
    ) {
      throw new Error(
        'Configure a secure OTP_PEPPER of at least 32 characters.'
      );
    }

    if (
      process.env.SMS_PROVIDER !== 'twilio' ||
      !process.env.TWILIO_ACCOUNT_SID ||
      !process.env.TWILIO_AUTH_TOKEN ||
      !process.env.TWILIO_FROM
    ) {
      throw new Error(
        'Production requires a configured SMS provider.'
      );
    }

    if (!process.env.CLAMAV_HOST) {
      throw new Error(
        'Production requires an attachment malware scanner.'
      );
    }

    if (
      process.env.STORAGE_DRIVER !== 's3' ||
      !process.env.S3_BUCKET ||
      !process.env.S3_ACCESS_KEY_ID ||
      !process.env.S3_SECRET_ACCESS_KEY
    ) {
      throw new Error(
        'Production requires persistent object storage.'
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | Database Initialization
  |--------------------------------------------------------------------------
  */

  await migrate();

  await migrateGuardian();

  await initializeMasterData();
  if (evaluationMode) {
    const stamp = now();
    await db('users').insert({id:uid(),name:'Administrator (Evaluation)',email:'admin',phone:'9000000000',role:'ADMIN',is_active:true,password_hash:await bcrypt.hash('admin',12),created_at:stamp,updated_at:stamp});
    console.warn('ISOLATED PUBLIC EVALUATION MODE: shared administrator credentials, fictional data only; records reset on restart.');
  } else if (!(await db('users').where({role:'ADMIN'}).first())) {
    console.warn('No administrator exists. Create one manually with npm run setup:admin.');
  }
  if (process.env.RENDER === 'true' && !process.env.DATABASE_URL?.trim()) {
    console.warn('Render temporary SQLite: accounts and records are lost on restart. Configure persistent DATABASE_URL for ongoing access.');
  }


  /*
  |--------------------------------------------------------------------------
  | Start Server
  |--------------------------------------------------------------------------
  */

  const server = app.listen(port, host, () => {
    console.log(
      `Public Grievance Portal API ready on ${host}:${port}`
    );
  });

  /*
  |--------------------------------------------------------------------------
  | Notification Processing
  |--------------------------------------------------------------------------
  */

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
        .where({
          status: 'queued',
        })
        .orderBy('created_at', 'asc')
        .limit(8);

      for (const item of queued) {
        try {
          await dispatchSms(item.id);
        } catch (error) {
          console.error(
            'SMS dispatch failed',
            item.id,
            (error as Error).message
          );
        }
      }
    } catch (error) {
      console.error('Outbox poll failed', error);
    } finally {
      processing = false;
    }
  }, 20000);

  /*
  |--------------------------------------------------------------------------
  | Database Maintenance
  |--------------------------------------------------------------------------
  */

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
        .where({
          status: 'sending',
        })
        .where(
          'attempted_at',
          '<',
          new Date(
            Date.now() - 600000
          ).toISOString()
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

  /*
  |--------------------------------------------------------------------------
  | Graceful Shutdown
  |--------------------------------------------------------------------------
  */

  let shuttingDown = false;

  const shutdown = async () => {
    if (shuttingDown) return;

    shuttingDown = true;

    clearInterval(interval);
    clearInterval(maintenance);

    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });

    await db.destroy();

    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Startup error:', error);

  process.exit(1);
});