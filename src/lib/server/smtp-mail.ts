import nodemailer from 'nodemailer'

function getMailConfig() {
  const host = process.env.SMTP_HOST || process.env.EMAIL_HOST || ''
  const port = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 465)
  const user = (process.env.SMTP_USER || process.env.EMAIL_USER || '').trim()
  const pass = (process.env.SMTP_PASS || process.env.EMAIL_PASS || '').trim()
  const fromEmail = (process.env.SMTP_FROM_EMAIL || user).trim()
  const fromName = (process.env.SMTP_FROM_NAME || 'MB Optical').trim()
  const rejectUnauthorized = process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false'

  if (!host || !Number.isInteger(port) || !user || !pass || !fromEmail) {
    throw new Error('Configuração SMTP incompleta no servidor.')
  }
  return { host, port, user, pass, fromEmail, fromName, rejectUnauthorized }
}

export function createSmtpMailer() {
  const mail = getMailConfig()
  const transporter = nodemailer.createTransport({
    host: mail.host,
    port: mail.port,
    secure: mail.port === 465,
    auth: { user: mail.user, pass: mail.pass },
    tls: { rejectUnauthorized: mail.rejectUnauthorized },
  })
  return { transporter, from: { name: mail.fromName, address: mail.fromEmail } }
}
