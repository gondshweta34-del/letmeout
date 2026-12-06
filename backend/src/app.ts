import crypto from 'node:crypto';
import Fastify, { FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { adminRoutes } from './routes/admin.js';
import { hodRoutes } from './routes/hod.js';
import { staffAuthRoutes } from './routes/staffAuth.js';
import { studentAuthRoutes } from './routes/studentAuth.js';
import { studentPortalRoutes } from './routes/studentPortal.js';
import { watchmanRoutes } from './routes/watchman.js';
import { AppError, formatErrorEnvelope } from './utils/errors.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
    genReqId: () => `req_${crypto.randomUUID().replace(/-/g, '')}`,
  });

  app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  });

  app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  app.register(cookie, {
    secret: env.SESSION_SECRET,
  });

  app.register(multipart, {
    limits: {
      fileSize: env.MAX_UPLOAD_BYTES,
      files: 1,
    },
  });

  app.register(rateLimit, {
    global: true,
    max: 120,
    timeWindow: '1 minute',
    errorResponseBuilder: (_req, context) =>
      new AppError(
        429,
        'RATE_LIMIT_EXCEEDED',
        `Too many requests. Retry after ${Math.ceil(context.ttl / 1000)} seconds.`,
      ),
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply
        .status(error.statusCode)
        .send(formatErrorEnvelope(error.code, error.message, request.id, error.details));
    }

    if (error instanceof ZodError) {
      const details = error.errors.map((issue) => ({
        field: issue.path.join('.') || undefined,
        reason: issue.message,
      }));
      return reply
        .status(400)
        .send(formatErrorEnvelope('VALIDATION_ERROR', 'Request validation failed.', request.id, details));
    }

    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;

    if (statusCode === 413) {
      return reply
        .status(413)
        .send(formatErrorEnvelope('PAYLOAD_TOO_LARGE', 'Uploaded file exceeds size limit.', request.id));
    }

    if (statusCode >= 500) {
      request.log.error({ err: error }, 'Unhandled internal server error');
    }

    const code = statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR';
    const message =
      statusCode >= 500
        ? 'An unexpected error occurred.'
        : error instanceof Error
          ? error.message
          : 'Request failed.';
    return reply.status(statusCode).send(formatErrorEnvelope(code, message, request.id));
  });

  app.setNotFoundHandler((request, reply) => {
    return reply
      .status(404)
      .send(formatErrorEnvelope('NOT_FOUND', `Route ${request.method} ${request.url} not found.`, request.id));
  });

  app.get('/api/v1/health', async (request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return reply.status(200).send({
        status: 'ok',
        service: 'outpass-backend',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      request.log.error({ err }, 'Database health check failed');
      return reply
        .status(503)
        .send(formatErrorEnvelope('DATABASE_UNAVAILABLE', 'Database connectivity check failed.', request.id));
    }
  });

  app.register(studentAuthRoutes);
  app.register(studentPortalRoutes);
  app.register(staffAuthRoutes);
  app.register(adminRoutes);
  app.register(hodRoutes);
  app.register(watchmanRoutes);

  return app;
}
