import nodemailer from 'nodemailer';
import { formatPKR } from '@trak/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface EmailPreview {
  id: string;
  template: 'ORDER_CONFIRMATION' | 'SHIPPING_DISPATCHED' | 'PAYMENT_FAILED';
  to: string;
  subject: string;
  html: string;
  text: string;
  status: 'SENT' | 'LOGGED_PREVIEW' | 'RETRY_SUCCEEDED';
  attempts: number;
  createdAt: string;
}

const previewStore: EmailPreview[] = [];

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderEmailTemplate(
  template: EmailPreview['template'],
  data: {
    customerName: string;
    orderNumber: string;
    totalPaisa: number;
    trackingNumber?: string;
    city?: string;
  }
): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(data.customerName);
  const safeOrder = escapeHtml(data.orderNumber);
  const formattedTotal = formatPKR(data.totalPaisa);

  if (template === 'SHIPPING_DISPATCHED') {
    const safeTracking = escapeHtml(data.trackingNumber || 'Pending');
    const safeCity = escapeHtml(data.city || 'Pakistan');
    return {
      subject: `TRAK Dispatch — Order ${data.orderNumber} is on its way`,
      text: `Hello ${data.customerName}, your TRAK order ${data.orderNumber} has shipped to ${data.city || 'Pakistan'}. Tracking: ${data.trackingNumber || 'Pending'}. (Demo project preview)`,
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e5e5;">
        <p style="font-size:12px;letter-spacing:0.12em;color:#575a63;">TRAK ATELIER · DISPATCH NOTICE</p>
        <h2 style="margin:8px 0 16px;">Your parcel is moving to ${safeCity}.</h2>
        <p>Hello ${safeName}, order <strong>${safeOrder}</strong> has left our Karachi studio.</p>
        <p style="margin:16px 0;padding:12px;background:#f7f6f2;">Tracking ID: <strong>${safeTracking}</strong></p>
        <p style="font-size:12px;color:#575a63;">Demo project notice: no real shipment or charge has been created.</p>
      </div>`,
    };
  }

  if (template === 'PAYMENT_FAILED') {
    return {
      subject: `TRAK Payment Notice — Action required for ${data.orderNumber}`,
      text: `Hello ${data.customerName}, your simulated test payment for ${data.orderNumber} (${formattedTotal}) did not clear. You may retry from your order page.`,
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e5e5;">
        <p style="font-size:12px;letter-spacing:0.12em;color:#d94e28;">TRAK ATELIER · PAYMENT FAILED</p>
        <h2 style="margin:8px 0 16px;">Simulated payment declined</h2>
        <p>Hello ${safeName}, payment for order <strong>${safeOrder}</strong> (${formattedTotal}) was declined in test mode.</p>
        <p style="font-size:12px;color:#575a63;">Demo project notice: no real charge occurred.</p>
      </div>`,
    };
  }

  return {
    subject: `TRAK Order Confirmed — ${data.orderNumber}`,
    text: `Hello ${data.customerName}, thank you for placing demo order ${data.orderNumber} totaling ${formattedTotal}. Tracking: ${data.trackingNumber || 'Assigned'}. (Demo project, no real orders or payments)`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e5e5;">
      <p style="font-size:12px;letter-spacing:0.12em;color:#575a63;">TRAK ATELIER · ORDER CONFIRMATION</p>
      <h2 style="margin:8px 0 16px;">Exhibition pair reserved: ${safeOrder}</h2>
      <p>Hello ${safeName}, we have logged your order totaling <strong>${formattedTotal}</strong>.</p>
      <p>Tracking Reference: <strong>${escapeHtml(data.trackingNumber || 'Pending')}</strong></p>
      <p style="font-size:12px;color:#575a63;margin-top:20px;">Demo project, no real orders or payments.</p>
    </div>`,
  };
}

async function deliverWithRetries(
  preview: EmailPreview,
  maxRetries = 2
): Promise<void> {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) {
    preview.status = 'LOGGED_PREVIEW';
    preview.attempts = 1;
    return;
  }

  const transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    auth: { user: env.smtpUser, pass: env.smtpPass },
  });

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    preview.attempts = attempt;
    try {
      await transporter.sendMail({
        from: env.emailFrom,
        to: preview.to,
        subject: preview.subject,
        text: preview.text,
        html: preview.html,
      });
      preview.status = attempt > 1 ? 'RETRY_SUCCEEDED' : 'SENT';
      return;
    } catch (err) {
      logger.warn('Email delivery attempt failed', { attempt, err: String(err) });
      if (attempt === maxRetries) {
        preview.status = 'LOGGED_PREVIEW';
      }
    }
  }
}

export function enqueueOrderEmail(
  template: EmailPreview['template'],
  to: string,
  data: {
    customerName: string;
    orderNumber: string;
    totalPaisa: number;
    trackingNumber?: string;
    city?: string;
  }
): void {
  const rendered = renderEmailTemplate(template, data);
  const entry: EmailPreview = {
    id: `mail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    template,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    status: 'LOGGED_PREVIEW',
    attempts: 0,
    createdAt: new Date().toISOString(),
  };

  previewStore.unshift(entry);
  if (previewStore.length > 40) {
    previewStore.length = 40;
  }

  // Fire-and-forget background queue simulation
  setImmediate(() => {
    void deliverWithRetries(entry);
  });
}

export function getEmailPreviews(): EmailPreview[] {
  return previewStore;
}

export function getDefaultTemplateShowcase(): Array<{
  template: EmailPreview['template'];
  subject: string;
  html: string;
}> {
  const templates: EmailPreview['template'][] = [
    'ORDER_CONFIRMATION',
    'SHIPPING_DISPATCHED',
    'PAYMENT_FAILED',
  ];
  return templates.map((t) => {
    const rendered = renderEmailTemplate(t, {
      customerName: 'Ayesha Siddiqui',
      orderNumber: 'TRK-2026-1001',
      totalPaisa: 1_850_000,
      trackingNumber: 'TRKPK-884120',
      city: 'Karachi',
    });
    return { template: t, subject: rendered.subject, html: rendered.html };
  });
}
