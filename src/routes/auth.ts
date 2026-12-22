// src/routes/auth.ts

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AuthService } from '../services/auth.service';

const sendOtpSchema = z.object({
  phone: z.string().min(10)
});

const verifyOtpSchema = z.object({
  phone: z.string().min(10),
  code: z.string().length(6)
});

const setPinSchema = z.object({
  currentPin: z.string().optional(),
  newPin: z.string().length(4)
});

const verifyPinSchema = z.object({
  pin: z.string().length(4)
});

export async function authRoutes(app: FastifyInstance) {
  const authService = new AuthService();

  // POST /auth/send-otp
  app.post('/send-otp', async (req, reply) => {
    const parse = sendOtpSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }
    await authService.sendOtp(parse.data.phone);
    return { success: true, message: 'OTP sent' };
  });

  // POST /auth/verify-otp
  app.post('/verify-otp', async (req, reply) => {
    const parse = verifyOtpSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }
    const { token, user } = await authService.verifyOtp(parse.data.phone, parse.data.code);
    return { token, user };
  });

  // POST /auth/set-pin
  app.post('/set-pin', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parse = setPinSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }
    await authService.setPin(req.user!.id, parse.data.currentPin ?? null, parse.data.newPin);
    return { success: true };
  });

  // POST /auth/verify-pin
  app.post('/verify-pin', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parse = verifyPinSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }
    const pinToken = await authService.verifyPin(req.user!.id, parse.data.pin);
    return { token: pinToken };
  });
}
