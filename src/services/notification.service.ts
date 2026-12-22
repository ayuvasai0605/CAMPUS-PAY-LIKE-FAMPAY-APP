// src/services/notification.service.ts

/**
 * Notification service for Email/SMS (mockable).
 * Pilot uses mock providers; real integrations can be swapped in here.
 */

export class NotificationService {
  async sendSms(phone: string, message: string): Promise<void> {
    console.log(`[MOCK SMS] To ${phone}: ${message}`);
  }

  async sendEmail(to: string, subject: string, body: string): Promise<void> {
    console.log(`[MOCK EMAIL] To ${to}: ${subject}\n${body}`);
  }
}

export const notificationService = new NotificationService();
