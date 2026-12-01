import nodemailer from 'nodemailer';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { emitToUser } from '../sockets/index.js';

let mailTransporter = null;

function getMailTransporter() {
  if (mailTransporter) return mailTransporter;
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    mailTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
    return mailTransporter;
  }
  return null;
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
  const smsConfigured = Boolean(process.env.SMS_PROVIDER_API_KEY);
  const isSimulated = (sendEmail && !transporter) || (sendSms && !smsConfigured);

  let emailStatus = 'not_requested';
  let smsStatus = 'not_requested';

  if (sendEmail) {
    if (transporter) {
      try {
        const user = await User.findById(recipientId).select('email name');
        if (user?.email) {
          await transporter.sendMail({
            from: process.env.SMTP_FROM || 'noreply@bloodconnect.local',
            to: user.email,
            subject: `[BloodConnect] ${title}`,
            text: message
          });
          emailStatus = 'sent';
        }
      } catch (err) {
        console.error('[Notification] Email dispatch failed:', err.message);
        emailStatus = 'failed';
      }
    } else {
      emailStatus = 'simulated_dev_log';
    }
  }

  if (sendSms) {
    if (smsConfigured) {
      // Integration point for configured SMS gateway
      smsStatus = 'queued_provider';
    } else {
      smsStatus = 'simulated_dev_log';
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
