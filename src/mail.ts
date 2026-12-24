import nodemailer from 'nodemailer';
import { config } from './config';

export type SendMail = (to: string, subject: string, text: string) => Promise<void>;

function gmail(): SendMail {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: config.gmailUser, pass: config.gmailAppPassword },
  });
  return async (to, subject, text) => {
    await transporter.sendMail({ from: config.gmailUser, to, subject, text });
  };
}

export const sendMail: SendMail | null =
  !config.demo && config.gmailUser && config.gmailAppPassword ? gmail() : null;
