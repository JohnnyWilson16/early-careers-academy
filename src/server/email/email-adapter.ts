import "server-only";
import { logger } from "@/lib/logger";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends email without letting a delivery failure break the core workflow. Failures are logged.
 * EMAIL_DRIVER=console writes the email to the log (development), EMAIL_DRIVER=none drops it.
 * ponytail: no provider yet, add an adapter here when one is chosen.
 */
export async function sendEmailSafely(message: EmailMessage) {
  if (process.env.EMAIL_DRIVER === "none") return;
  try {
    logger.info("email.sent", { driver: "console", to: message.to, subject: message.subject, text: message.text });
  } catch (err) {
    logger.error("email.failed", { to: message.to, subject: message.subject, err });
  }
}
