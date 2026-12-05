import "server-only";
import { logger } from "@/lib/logger";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Email delivery port. Swap the implementation (SES, Postmark, SMTP) without touching business code. */
export interface EmailAdapter {
  send(message: EmailMessage): Promise<void>;
}

/** Development adapter: writes the email to the structured log so links (invites, resets) are visible. */
class ConsoleEmailAdapter implements EmailAdapter {
  async send(message: EmailMessage) {
    logger.info("email.sent", { driver: "console", to: message.to, subject: message.subject, text: message.text });
  }
}

class NoopEmailAdapter implements EmailAdapter {
  async send() {}
}

let adapter: EmailAdapter | undefined;

export function getEmailAdapter(): EmailAdapter {
  if (!adapter) adapter = process.env.EMAIL_DRIVER === "none" ? new NoopEmailAdapter() : new ConsoleEmailAdapter();
  return adapter;
}

/** Sends email without letting a delivery failure break the core workflow. Failures are logged. */
export async function sendEmailSafely(message: EmailMessage) {
  try {
    await getEmailAdapter().send(message);
  } catch (err) {
    logger.error("email.failed", { to: message.to, subject: message.subject, err });
  }
}
