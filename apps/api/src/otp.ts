import { randomInt } from 'node:crypto';
import { db, now, uid } from './db.js';
import { otpDigest, safeMatch } from './security.js';
import { sendSms } from './sms.js';

export type Purpose = 'staff' | 'citizen' | 'admin';

const error = (status: number, message: string) =>
  Object.assign(new Error(message), { status });

export async function requestOtp(
  phone: string,
  purpose: Purpose,
  userId: string | null,
  language = 'en'
) {
  const mock =
    process.env.SMS_PROVIDER === 'mock' &&
    ['development', 'test'].includes(process.env.NODE_ENV || '') &&
    process.env.RENDER !== 'true';

  if (!mock && process.env.SMS_PROVIDER !== 'twilio') {
    throw error(
      503,
      'OTP SMS is unavailable. Contact the office.'
    );
  }

  const code = String(randomInt(100000, 1000000));
  const challenge = uid();
  const stamp = now();

  await db.transaction(async tx => {
    const key = purpose + ':' + phone;

    await tx('otp_throttle')
      .insert({
        key,
        last_request_at: stamp,
      })
      .onConflict('key')
      .ignore();

    await tx('otp_throttle')
      .where({ key })
      .forUpdate()
      .first();

    const recent = await tx('otp_challenges')
      .where({ phone, purpose })
      .where(
        'created_at',
        '>',
        new Date(Date.now() - 60000).toISOString()
      )
      .first();

    if (recent) {
      throw error(
        429,
        'Wait 60 seconds before requesting another code.'
      );
    }

    const count = await tx('otp_challenges')
      .where({ phone, purpose })
      .where(
        'created_at',
        '>',
        new Date(Date.now() - 3600000).toISOString()
      )
      .count({ n: '*' })
      .first();

    if (Number(count?.n) >= 5) {
      throw error(
        429,
        'Too many codes requested. Try again later.'
      );
    }

    await tx('otp_throttle')
      .where({ key })
      .update({
        last_request_at: stamp,
      });

    await tx('otp_challenges')
      .where({ phone, purpose })
      .whereNull('consumed_at')
      .update({
        consumed_at: stamp,
      });

    await tx('otp_challenges').insert({
      id: challenge,
      user_id: userId || 'PUBLIC',
      phone,
      purpose,
      digest: otpDigest(purpose + ':' + phone, code),
      attempts: 0,
      created_at: stamp,
      expires_at: new Date(
        Date.now() + 300000
      ).toISOString(),
    });
  });

  if (!userId && purpose !== 'citizen') {
    return {
      message:
        'If this number is registered, a code has been sent.',
      retryAfter: 60,
    };
  }

  if (!mock) {
    try {
      const message =
        language === 'hi'
          ? `जन शिकायत पोर्टल ओटीपी: ${code}। 5 मिनट के लिए मान्य। किसी से साझा न करें।`
          : language === 'mr'
            ? `जन शिकायत पोर्टल ओटीपी: ${code}. 5 मिनिटांसाठी वैध. कोणालाही सांगू नका.`
            : `Public Grievance Portal verification code: ${code}. Valid 5 minutes. Never share this code.`;

      await sendSms(phone, message);
    } catch (e) {
      await db('otp_challenges')
        .where({ id: challenge })
        .update({
          consumed_at: now(),
        });

      throw e;
    }
  }

  return {
    message: mock
      ? 'Development OTP generated. No real SMS sent.'
      : purpose === 'staff'
        ? 'If this number is registered, a code has been sent.'
        : 'Verification code sent.',

    retryAfter: 60,

    ...(mock ? { devOtp: code } : {}),
  };
}

export async function consumeOtp(
  tx: any,
  phone: string,
  purpose: Purpose,
  code: string,
  userId?: string
) {
  if (!/^\d{6}$/.test(code)) {
    return false;
  }

  const query = tx('otp_challenges')
    .where({ phone, purpose })
    .whereNull('consumed_at')
    .where('expires_at', '>', now())
    .where('attempts', '<', 5);

  if (userId) {
    query.where({ user_id: userId });
  }

  const challenge = await query
    .orderBy('created_at', 'desc')
    .forUpdate()
    .first();

  if (!challenge) {
    return false;
  }

  const good = safeMatch(
    challenge.digest,
    otpDigest(purpose + ':' + phone, code)
  );

  const changed = await tx('otp_challenges')
    .where({
      id: challenge.id,
      attempts: challenge.attempts,
    })
    .whereNull('consumed_at')
    .update({
      attempts: challenge.attempts + 1,

      ...(good ? { consumed_at: now() } : {}),
    });

  return changed && good ? challenge : false;
}