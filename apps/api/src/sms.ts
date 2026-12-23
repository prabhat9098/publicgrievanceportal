import { db, now, uid } from './db.js';

const provider = () =>
  process.env.SMS_PROVIDER || 'disabled';

const mockAllowed = () =>
  provider() === 'mock' &&
  ['development', 'test'].includes(process.env.NODE_ENV || '') &&
  process.env.RENDER !== 'true';

export function smsState() {
  return {
    provider:
      provider() === 'twilio'
        ? 'configured'
        : mockAllowed()
          ? 'development-simulator'
          : 'not-configured',

    automatic:
      process.env.SMS_NOTIFICATIONS_ENABLED === 'true',
  };
}

export async function sendSms(
  phone: string,
  message: string
) {
  if (mockAllowed()) {
    console.info('[DEVELOPMENT SMS simulated]');

    return {
      status: 'simulated',
      id: 'mock-' + uid(),
    };
  }

  if (provider() !== 'twilio') {
    throw Object.assign(
      new Error(
        'SMS provider is not configured. No message was sent.'
      ),
      { status: 409 }
    );
  }

  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;

  if (!sid || !token || !from) {
    throw Object.assign(
      new Error('SMS provider credentials are incomplete.'),
      { status: 503 }
    );
  }

  const data = new URLSearchParams({
    To: '+91' + phone,
    From: from,
    Body: message,
  });

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',

      headers: {
        Authorization:
          'Basic ' +
          Buffer.from(`${sid}:${token}`).toString('base64'),

        'Content-Type':
          'application/x-www-form-urlencoded',
      },

      body: data,

      signal: AbortSignal.timeout(10000),
    }
  );

  const payload = await response.json() as {
    sid?: string;
    message?: string;
  };

  if (!response.ok) {
    throw Object.assign(
      new Error('SMS provider rejected the request.'),
      {
        status: 502,
        definitive:
          response.status >= 400 &&
          response.status < 500,
      }
    );
  }

  if (!payload.sid) {
    throw new Error(
      'Provider response did not confirm acceptance.'
    );
  }

  return {
    status: 'submitted',
    id: payload.sid,
  };
}

export async function queueSms(
  trx: any,
  application: any,
  phone: string,
  createdBy: string,
  kind: 'submitted' | 'status'
) {
  const enabled =
    process.env.SMS_NOTIFICATIONS_ENABLED === 'true';

  const language =
    application.preferred_language || 'en';

  const statuses: Record<string, Record<string, string>> = {
    hi: {
      Received: 'प्राप्त',
      'In Progress': 'प्रक्रिया में',
      Reviewed: 'समीक्षा पूर्ण',
      Completed: 'पूर्ण',
      Rejected: 'अस्वीकृत',
    },

    mr: {
      Received: 'प्राप्त',
      'In Progress': 'प्रक्रियेत',
      Reviewed: 'पुनरावलोकन पूर्ण',
      Completed: 'पूर्ण',
      Rejected: 'नाकारलेले',
    },
  };

  const localizedStatus =
    statuses[language]?.[application.status] ||
    application.status;

  const reference =
    application.inward_no || application.reference;

  const message =
    language === 'hi'
      ? kind === 'submitted'
        ? `जन शिकायत पोर्टल: आपका आवेदन ${reference} प्राप्त हुआ है। इस क्रमांक को सुरक्षित रखें।`
        : `जन शिकायत पोर्टल: आवेदन ${application.reference} की स्थिति अब ${localizedStatus} है।`
      : language === 'mr'
        ? kind === 'submitted'
          ? `जन शिकायत पोर्टल: आपला अर्ज ${reference} प्राप्त झाला आहे. हा क्रमांक जतन करा.`
          : `जन शिकायत पोर्टल: अर्ज ${application.reference} ची स्थिती आता ${localizedStatus} आहे.`
        : kind === 'submitted'
          ? `Public Grievance Portal: Your application ${reference} has been received. Keep this reference number.`
          : `Public Grievance Portal: Application ${application.reference} is now ${application.status}. Thank you.`;

  const notification = {
    id: uid(),
    application_id: application.id,
    recipient: phone,
    channel: 'SMS',
    template_key: kind,
    message,
    status: enabled ? 'queued' : 'draft',
    attempts: 0,
    created_by: createdBy,
    created_at: now(),
  };

  await trx('notification_outbox').insert(notification);

  return notification.id;
}

export async function dispatchSms(id: string) {
  const item = await db('notification_outbox')
    .where({ id })
    .first();

  if (!item) {
    throw Object.assign(
      new Error('Message not found'),
      { status: 404 }
    );
  }

  if (
    !['draft', 'queued', 'failed'].includes(item.status) ||
    item.attempts >= 3
  ) {
    throw Object.assign(
      new Error(
        'Message already processed or retry limit reached.'
      ),
      { status: 409 }
    );
  }

  const claim = await db('notification_outbox')
    .where({
      id,
      status: item.status,
      attempts: item.attempts,
    })
    .update({
      status: 'sending',
      attempted_at: now(),
      attempts: item.attempts + 1,
    });

  if (!claim) {
    throw Object.assign(
      new Error('Message is already processing.'),
      { status: 409 }
    );
  }

  try {
    const sent = await sendSms(
      item.recipient,
      item.message
    );

    await db('notification_outbox')
      .where({
        id,
        status: 'sending',
      })
      .update({
        status: sent.status,
        provider_id: sent.id,
        sent_at: now(),
        error: null,
      });
  } catch (e: any) {
    const status =
      e.definitive ||
      e.status === 409 ||
      e.status === 503
        ? 'failed'
        : 'needs_review';

    await db('notification_outbox')
      .where({
        id,
        status: 'sending',
      })
      .update({
        status,

        error:
          status === 'failed'
            ? 'Provider rejected request or configuration unavailable.'
            : 'Delivery outcome unknown. Check provider records before retrying.',
      });

    throw Object.assign(
      new Error(
        'SMS could not be confirmed. Review the outbox.'
      ),
      { status: 502 }
    );
  }

  return await db('notification_outbox')
    .where({ id })
    .first();
}