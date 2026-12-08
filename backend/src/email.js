import nodemailer from 'nodemailer';
export function createEmailService(env = process.env, transporter) {
  const transport =
    transporter ??
    nodemailer.createTransport(
      {
        host: env.SMTP_HOST,
        port: Number(env.SMTP_PORT || 587),
        secure: String(env.SMTP_SECURE).toLowerCase() === 'true',
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      },
      { disableFileAccess: true, disableUrlAccess: true },
    );
  const escapeHtml = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
    );
  const shell = (content) =>
    `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172018"><div style="background:#FFF8EC;padding:28px;border-radius:18px"><h1 style="color:#176B3A;margin:0">Bayti<span style="color:#EF6C00">Bite</span></h1>${content}</div></div>`;
  return {
    async sendVerificationOtp(to, otp) {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to,
        subject: 'Verify your BaytiBite email',
        text: `Your BaytiBite verification code is ${otp}. It expires in 5 minutes. Never share this code.`,
        html: shell(
          `<h2>Verify your email</h2><p>Use this verification code to finish creating your account:</p><div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#EF6C00;background:white;padding:18px;text-align:center;border-radius:14px">${otp}</div><p>This code expires in <strong>5 minutes</strong>.</p><p style="color:#8F1D18"><strong>Never share this code.</strong> BaytiBite will never ask for it by phone or message.</p>`,
        ),
      });
    },
    async sendPasswordResetOtp(to, otp) {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to,
        subject: 'Reset your BaytiBite password',
        text: `Your BaytiBite password-reset code is ${otp}. It expires in 5 minutes. Never share this code. If you did not request this, ignore this email.`,
        html: shell(
          `<h2>Reset your password</h2><p>Use this six-digit code to continue:</p><div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#EF6C00;background:white;padding:18px;text-align:center;border-radius:14px">${otp}</div><p>This code expires in <strong>5 minutes</strong>.</p><p style="color:#8F1D18"><strong>Never share this code.</strong></p><p>If you did not request a password reset, you can safely ignore this email.</p>`,
        ),
      });
    },
    async sendPasswordChanged(to) {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to,
        subject: 'Your BaytiBite password was changed',
        text: 'Your BaytiBite password was changed successfully. If you did not do this, contact support immediately.',
        html: shell(
          '<h2>Password changed</h2><p>Your BaytiBite password was changed successfully.</p><p>If you did not do this, contact support immediately.</p>',
        ),
      });
    },
    async sendOrderUpdate(to, orderId, status) {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to,
        subject: `BaytiBite order ${status}`,
        text: `Your BaytiBite order ${orderId} is now ${status}.`,
        html: shell(
          `<h2>Order update</h2><p>Your order <strong>${escapeHtml(orderId)}</strong> is now <strong>${escapeHtml(status)}</strong>.</p>`,
        ),
      });
    },
    async sendSupportCreated(to, ticketId) {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to,
        subject: 'New BaytiBite support ticket',
        text: `A new support ticket (${ticketId}) was created. Open Support Management to review it.`,
        html: shell(
          `<h2>New support ticket</h2><p>Ticket <strong>${escapeHtml(ticketId)}</strong> was created. Open Support Management to review it.</p>`,
        ),
      });
    },
    async sendSupportReply(to, ticketId) {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to,
        subject: 'BaytiBite support replied',
        text: `A support reply was added to ticket ${ticketId}. Open BaytiBite to read it.`,
        html: shell(
          `<h2>Support replied</h2><p>A reply was added to ticket <strong>${escapeHtml(ticketId)}</strong>. Open BaytiBite to view the conversation.</p>`,
        ),
      });
    },
    async sendSupportResolved(to, ticketId) {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to,
        subject: 'BaytiBite support ticket resolved',
        text: `Support ticket ${ticketId} was resolved. Open BaytiBite to review or close it.`,
        html: shell(
          `<h2>Ticket resolved</h2><p>Ticket <strong>${escapeHtml(ticketId)}</strong> was resolved. Open BaytiBite to review it.</p>`,
        ),
      });
    },
  };
}
