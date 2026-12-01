import nodemailer from "nodemailer";
import { config } from "../config.js";

const transport = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null;

if (!transport && config.isProduction) {
  console.warn("SMTP_URL is not set: password reset emails will only be written to the log.");
}

/** Sends an email, or logs it when no SMTP server is configured (local development). */
export const sendMail = async ({ to, subject, text }) => {
  if (!transport) {
    console.log(`\n[email] To: ${to}\n[email] Subject: ${subject}\n${text}\n`);
    return;
  }
  await transport.sendMail({ from: config.mailFrom, to, subject, text });
};
