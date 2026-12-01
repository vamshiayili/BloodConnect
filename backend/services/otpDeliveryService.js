import nodemailer from 'nodemailer';
import { OTP_EXPIRY_MINUTES } from './otpService.js';

export class OtpDeliveryError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'OtpDeliveryError';
    this.statusCode = statusCode;
  }
}

let testDeliveryOverrides = null;

export function setOtpDeliveryOverridesForTests(overrides) {
  if (process.env.NODE_ENV !== 'test') return;
  testDeliveryOverrides = overrides;
}

export function isEmailOtpConfigured() {
  if (process.env.NODE_ENV === 'test' && testDeliveryOverrides?.sendEmailOtp) {
    return true;
  }
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function isRealTwilioConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      (process.env.TWILIO_PHONE_NUMBER || process.env.TWILIO_MESSAGING_SERVICE_SID)
  );
}

export function isSmsOtpConfigured() {
  if (process.env.NODE_ENV === 'test' && testDeliveryOverrides?.sendSmsOtp) {
    return true;
  }
  return isRealTwilioConfigured();
}

function buildMailTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

export async function sendEmailOtp({ toEmail, otp, expiryMinutes = OTP_EXPIRY_MINUTES }) {
  if (process.env.NODE_ENV === 'test' && testDeliveryOverrides?.sendEmailOtp) {
    return testDeliveryOverrides.sendEmailOtp({ toEmail, otp, expiryMinutes });
  }

  const transporter = buildMailTransporter();
  if (!transporter) {
    throw new OtpDeliveryError(
      'Email OTP service is not configured. Configure SMTP credentials on the server.',
      503
    );
  }

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: toEmail,
      subject: 'BloodConnect Email Verification Code',
      text: `Your BloodConnect verification code is ${otp}. This code expires in ${expiryMinutes} minutes. Do not share this code with anyone.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="color:#dc2626;margin:0 0 12px;">BloodConnect Verification</h2>
        <p style="color:#334155;font-size:14px;">Use the verification code below to verify your email address:</p>
        <div style="margin:18px 0;padding:14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;text-align:center;font-size:28px;font-weight:bold;letter-spacing:6px;color:#991b1b;">
          ${otp}
        </div>
        <p style="color:#64748b;font-size:12px;">This OTP expires in ${expiryMinutes} minutes. If you did not request this, you can safely ignore this email.</p>
      </div>`
    });
  } catch (err) {
    console.error('[OTP] Email delivery failed:', err.message);
    throw new OtpDeliveryError(
      'Failed to send OTP to your email address. Please verify the address or try again.',
      502
    );
  }
}

export async function sendSmsOtp({ toPhone, otp, expiryMinutes = OTP_EXPIRY_MINUTES }) {
  if (process.env.NODE_ENV === 'test' && testDeliveryOverrides?.sendSmsOtp) {
    return testDeliveryOverrides.sendSmsOtp({ toPhone, otp, expiryMinutes });
  }

  if (!isSmsOtpConfigured()) {
    throw new OtpDeliveryError(
      'Mobile SMS OTP provider (Twilio) is not configured on the server.',
      503
    );
  }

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
  params.set(
    'Body',
    `BloodConnect verification code: ${otp}. Valid for ${expiryMinutes} minutes. Do not share this code.`
  );

  try {
    const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString(),
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
      let providerErr = `HTTP ${response.status}`;
      try {
        const body = await response.json();
        if (body?.message) providerErr = body.message;
      } catch {
        // ignore JSON parse errors
      }
      console.error('[OTP] Twilio SMS delivery failed:', providerErr);
      throw new OtpDeliveryError(
        'Failed to deliver SMS OTP to your mobile number. Please check the number and try again.',
        502
      );
    }
  } catch (err) {
    if (err instanceof OtpDeliveryError) throw err;
    console.error('[OTP] SMS gateway request error:', err.message);
    throw new OtpDeliveryError(
      'Unable to reach the SMS gateway right now. Please try again shortly.',
      502
    );
  }
}
