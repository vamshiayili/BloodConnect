import nodemailer from 'nodemailer';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { emitToUser } from '../sockets/index.js';
import { isRealTwilioConfigured } from './otpDeliveryService.js';

function getMailTransporter() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
  return null;
}

async function sendTwilioAlertSms(toPhone, bodyText) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;

  const params = new URLSearchParams();
  params.set('To', toPhone);
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) {
    params.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID);
  } else {
    params.set('From', process.env.TWILIO_PHONE_NUMBER);
  }
  params.set('Body', bodyText);

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params.toString(),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) {
    throw new Error(`Twilio responded with status ${res.status}`);
  }
}

export async function dispatchNotification({
  recipientId,
  type,
  title,
  message,
  relatedRequest = null,
  metadata = {},
  sendEmail = false,
  sendSms = false
}) {
  const transporter = getMailTransporter();
  const smsConfigured = isRealTwilioConfigured();
  const isSimulated = (sendEmail && !transporter) || (sendSms && !smsConfigured);

  let emailStatus = 'not_requested';
  let smsStatus = 'not_requested';
  const recipientUser =
    sendEmail || sendSms
      ? await User.findById(recipientId).select('email phone name')
      : null;

  if (sendEmail) {
    if (transporter && recipientUser?.email) {
      try {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@bloodconnect.local',
          to: recipientUser.email,
          subject: `[BloodConnect] ${title}`,
          text: message
        });
        emailStatus = 'sent';
      } catch (err) {
        console.error('[Notification] Email dispatch failed:', err.message);
        emailStatus = 'failed';
      }
    } else if (!recipientUser?.email) {
      emailStatus = 'missing_recipient';
    } else {
      emailStatus = 'provider_unconfigured';
    }
  }

  if (sendSms) {
    if (smsConfigured && recipientUser?.phone) {
      try {
        await sendTwilioAlertSms(recipientUser.phone, `[BloodConnect] ${title}: ${message}`);
        smsStatus = 'sent';
      } catch (err) {
        console.error('[Notification] SMS dispatch failed:', err.message);
        smsStatus = 'failed';
      }
    } else if (!recipientUser?.phone) {
      smsStatus = 'missing_recipient';
    } else {
      smsStatus = 'provider_unconfigured';
    }
  }

  const notification = await Notification.create({
    recipient: recipientId,
    type,
    title,
    message,
    relatedRequest,
    isSimulatedChannel: isSimulated,
    deliverySummary: {
      inApp: true,
      emailStatus,
      smsStatus
    },
    metadata
  });

  emitToUser(recipientId, 'notification:new', notification.toObject());
  return notification;
}
