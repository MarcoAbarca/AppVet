import nodemailer from 'nodemailer';

export function isTutorPortalDevMode(env = process.env) {
  return env.TUTOR_PORTAL_DEV_MODE === 'true' && env.NODE_ENV !== 'production';
}

export function isLoopbackAddress(address) {
  return address === '127.0.0.1'
    || address === '::1'
    || address === '::ffff:127.0.0.1';
}

export function isTutorEmailConfigured(env = process.env) {
  const hasUser = Boolean(env.SMTP_USER);
  const hasPassword = Boolean(env.SMTP_PASSWORD);
  const port = Number(env.SMTP_PORT);
  return Boolean(
    env.SMTP_HOST
    && Number.isInteger(port)
    && port > 0
    && port <= 65535
    && env.TUTOR_EMAIL_FROM
  ) && hasUser === hasPassword;
}

export async function sendTutorAccessCode(email, code, env = process.env) {
  if (!isTutorEmailConfigured(env)) {
    throw new Error('Configura SMTP_HOST, SMTP_PORT y TUTOR_EMAIL_FROM para habilitar el portal.');
  }

  const port = Number(env.SMTP_PORT);
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    ...(env.SMTP_USER && env.SMTP_PASSWORD
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
      : {}),
  });

  await transporter.sendMail({
    from: env.TUTOR_EMAIL_FROM,
    to: email,
    subject: 'Tu código de acceso a AppVet',
    text: `Tu código de acceso es ${code}. Vence en 10 minutos. Si no solicitaste este código, ignora este correo.`,
  });
}
