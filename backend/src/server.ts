import 'dotenv/config';
import crypto from 'node:crypto';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';

type Role = 'user' | 'reviewer' | 'admin';

interface AuthClaims {
  sub: string;
  role: Role;
  email: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthClaims;
  }
}

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'dev-only-change-in-production-min-32-chars'
);
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const app = Fastify({
  logger: true,
  bodyLimit: 65_536,
  requestTimeout: 10_000,
});

const demoUsers = new Map<string, { id: string; email: string; passwordHash: string; role: Role }>([
  [
    'reviewer@scamshield.local',
    {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'reviewer@scamshield.local',
      passwordHash: hashPassword('CyberTeam@2026'),
      role: 'reviewer',
    },
  ],
]);

const idempotencyStore = new Map<string, { status: number; body: unknown; expiresAt: number }>();
const reviewQueue: Array<{
  id: string;
  lang: 'en' | 'te' | 'hi';
  verdict: string;
  score: number;
  redactedSample: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}> = [];

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(plain: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function redactSensitiveTokens(input: string): string {
  return input
    .replace(/\b\d{4,8}\b/g, '[REDACTED_CODE]')
    .replace(/\b\d{12}\b/g, '[REDACTED_ID]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[REDACTED_PAN]');
}

async function issueAccessToken(claims: AuthClaims): Promise<string> {
  return new SignJWT({ role: claims.role, email: claims.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(JWT_SECRET);
}

async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  const authHeader = request.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return reply.code(401).send({ error: 'unauthorized', message: 'Missing Bearer token' });
  }
  const token = authHeader.slice(7).trim();
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    const role = payload.role;
    if (
      typeof payload.sub !== 'string' ||
      (role !== 'user' && role !== 'reviewer' && role !== 'admin')
    ) {
      return reply.code(401).send({ error: 'invalid_token' });
    }
    request.authUser = {
      sub: payload.sub,
      role,
      email: typeof payload.email === 'string' ? payload.email : '',
    };
  } catch {
    return reply.code(401).send({ error: 'invalid_or_expired_token' });
  }
}

function requireRole(...roles: Role[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await authenticate(request, reply);
    if (reply.sent) return;
    if (!request.authUser || !roles.includes(request.authUser.role)) {
      return reply.code(403).send({ error: 'forbidden', message: 'Insufficient permissions' });
    }
  };
}

await app.register(helmet, { contentSecurityPolicy: false });
await app.register(cors, {
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      cb(null, true);
      return;
    }
    cb(new Error('Origin not allowed by CORS'), false);
  },
  credentials: true,
});
await app.register(rateLimit, {
  max: 120,
  timeWindow: '1 minute',
});

app.get('/healthz', async () => ({
  status: 'ok',
  service: 'scam-shield-backend',
  timestamp: new Date().toISOString(),
}));

const registerSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(128),
});

app.post('/api/v1/auth/register', async (request, reply) => {
  const parsed = registerSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
  }
  const email = parsed.data.email.toLowerCase();
  if (demoUsers.has(email)) {
    return reply.code(409).send({ error: 'email_exists' });
  }
  const user = {
    id: crypto.randomUUID(),
    email,
    passwordHash: hashPassword(parsed.data.password),
    role: 'user' as Role,
  };
  demoUsers.set(email, user);
  const accessToken = await issueAccessToken({ sub: user.id, role: user.role, email: user.email });
  return reply.code(201).send({
    accessToken,
    user: { id: user.id, email: user.email, role: user.role },
  });
});

const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(128),
});

app.post('/api/v1/auth/login', async (request, reply) => {
  const parsed = loginSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.code(400).send({ error: 'invalid_request' });
  }
  const email = parsed.data.email.toLowerCase();
  const user = demoUsers.get(email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return reply.code(401).send({ error: 'invalid_credentials' });
  }
  const accessToken = await issueAccessToken({ sub: user.id, role: user.role, email: user.email });
  return reply.send({
    accessToken,
    user: { id: user.id, email: user.email, role: user.role },
  });
});

const syncScanSchema = z.object({
  verdict: z.enum(['Safe', 'Suspicious', 'Likely Scam', 'Critical']),
  score: z.number().int().min(0).max(100),
  matchedCategories: z.array(z.string().max(64)).max(20),
  sampleForReview: z.string().max(4000).optional(),
  lang: z.enum(['en', 'te', 'hi']).default('en'),
});

app.post(
  '/api/v1/scans/sync',
  { preHandler: requireRole('user', 'reviewer', 'admin') },
  async (request, reply) => {
    const idempotencyKey = request.headers['idempotency-key'];
    const now = Date.now();
    if (typeof idempotencyKey === 'string' && idempotencyKey.length > 0) {
      const cached = idempotencyStore.get(idempotencyKey);
      if (cached && cached.expiresAt > now) {
        return reply.code(cached.status).send(cached.body);
      }
    }

    const parsed = syncScanSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_payload', details: parsed.error.flatten() });
    }

    const { verdict, score, matchedCategories, sampleForReview, lang } = parsed.data;
    const contentSha256 = crypto
      .createHash('sha256')
      .update(`${request.authUser?.sub}:${verdict}:${score}:${sampleForReview ?? ''}`)
      .digest('hex');

    let queuedForReview = false;
    if (sampleForReview && verdict !== 'Safe') {
      reviewQueue.unshift({
        id: crypto.randomUUID(),
        lang,
        verdict,
        score,
        redactedSample: redactSensitiveTokens(sampleForReview),
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      if (reviewQueue.length > 500) reviewQueue.pop();
      queuedForReview = true;
    }

    const body = {
      accepted: true,
      contentSha256,
      queuedForReview,
      matchedCategoriesCount: matchedCategories.length,
    };

    if (typeof idempotencyKey === 'string' && idempotencyKey.length > 0) {
      idempotencyStore.set(idempotencyKey, {
        status: 202,
        body,
        expiresAt: now + 5 * 60_000,
      });
    }

    return reply.code(202).send(body);
  }
);

app.get(
  '/api/v1/review/queue',
  { preHandler: requireRole('reviewer', 'admin') },
  async (request) => {
    const query = request.query as { status?: string };
    const filtered = query.status
      ? reviewQueue.filter((item) => item.status === query.status)
      : reviewQueue;
    return { items: filtered.slice(0, 100), total: filtered.length };
  }
);

const decisionSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});

app.patch(
  '/api/v1/review/queue/:id',
  { preHandler: requireRole('reviewer', 'admin') },
  async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = decisionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_decision' });
    }
    const item = reviewQueue.find((entry) => entry.id === id);
    if (!item) {
      return reply.code(404).send({ error: 'not_found' });
    }
    item.status = parsed.data.status;
    return reply.send({ item });
  }
);

const shutdown = async () => {
  app.log.info('Shutting down Scam Shield backend gracefully...');
  await app.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

app.listen({ port: PORT, host: HOST }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});