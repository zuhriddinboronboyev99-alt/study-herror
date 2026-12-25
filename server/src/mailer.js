import nodemailer from "nodemailer";
import { config, isSmtpConfigured } from "./config.js";

let transporter = null;

function getTransporter() {
  if (!isSmtpConfigured()) {
    const error = new Error(
      "Serverda Gmail sozlanmagan. server/.env fayliga EMAIL_USER va EMAIL_PASS (Google App Password) qiymatlarini kiriting."
    );
    error.statusCode = 503;
    throw error;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass
      }
    });
  }
  return transporter;
}

export async function sendVerificationCodeEmail({ to, firstName, code }) {
  const safeName = String(firstName || "O‘quvchi").replace(/[<>&"']/g, "");
  const mailer = getTransporter();
  await mailer.sendMail({
    from: config.smtp.from || config.smtp.user,
    to,
    subject: "Study Hero — 4 xonali tasdiqlash kodi",
    text: `Salom, ${safeName}!\n\nStudy Hero ro‘yxatdan o‘tish kodingiz: ${code}\n\nKod 5 daqiqa amal qiladi. Uni hech kimga bermang.`,
    html: `
      <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:480px;margin:0 auto;padding:28px;background:#f7f6fc;border-radius:14px;color:#222233">
        <div style="font-size:20px;font-weight:800;margin-bottom:16px">STUDY<span style="color:#755de9">HERO</span></div>
        <h2 style="margin:0 0 8px;font-size:20px">Email tasdiqlash kodi</h2>
        <p style="margin:0 0 18px;color:#55576b;font-size:14px;line-height:1.6">
          Salom, <b>${safeName}</b>! Ro‘yxatdan o‘tishni yakunlash uchun quyidagi 4 xonali kodni saytga kiriting:
        </p>
        <div style="background:#ffffff;border:1px solid #dfdcf2;border-radius:12px;padding:18px;text-align:center;font-size:34px;font-weight:800;letter-spacing:12px;color:#6247e0">
          ${code}
        </div>
        <p style="margin:18px 0 0;color:#737589;font-size:12px;line-height:1.6">
          Ushbu kod <b>5 daqiqa</b> amal qiladi. Agar bu so‘rovni siz yubormagan bo‘lsangiz, xabarga e’tibor bermang.
        </p>
      </div>
    `
  });
}
