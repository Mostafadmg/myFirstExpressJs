import nodemailer from "nodemailer";
import { readFile } from "node:fs/promises";

const RESET_LINK_MINUTES = 30;

const resetTemplate = await readFile(
  new URL("../email-templates/password-reset.html", import.meta.url),
  "utf8",
);

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendPasswordResetEmail(to, link) {
  const html = resetTemplate
    .replaceAll("{{RESET_LINK}}", link)
    .replaceAll("{{EXPIRES_MINUTES}}", String(RESET_LINK_MINUTES));

  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject: "Reset your Marketspace password",
    text: `Reset your Marketspace password: ${link}\n\nThis link works once and expires in ${RESET_LINK_MINUTES} minutes.\nIf you didn't ask for this, you can ignore this email.`,
    html,
  });

  return info;
}
