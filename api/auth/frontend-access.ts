import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

const ALLOWED_EMAIL = (process.env.NUAM_FRONTEND_ADMIN_EMAIL || 'admin@nuam.com').trim().toLowerCase();
const ALLOWED_HASH = hashSecret(process.env.NUAM_SEED_PASSWORD || 'nuam2026');

async function readBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Método no permitido.' }));
    return;
  }

  const body = await readBody(req);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Debe ingresar correo y contraseña.' }));
    return;
  }

  if (email !== ALLOWED_EMAIL || !verifySecret(password, ALLOWED_HASH)) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Credenciales inválidas. Acceso denegado.' }));
    return;
  }

  const secret = process.env.NUAM_JWT_SECRET || 'nuam-vercel-gateway-session-2026';
  const issuedAt = new Date().toISOString();
  const payload = Buffer.from(
    JSON.stringify({ sub: 'usr-admin-001', email: ALLOWED_EMAIL, role: 'admin', iat: Date.now() })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      accessToken: `nuam_jwt_${payload}.${sig}`,
      refreshToken: `nuam_ref_${crypto.randomBytes(24).toString('hex')}`,
      expiresIn: 3600,
      user: {
        id: 'usr-admin-001',
        email: ALLOWED_EMAIL,
        fullName: 'Administrador NUAM',
        role: 'admin',
        market: 'REGIONAL',
        active: true,
        lastLoginAt: issuedAt,
        createdAt: '2026-01-10T09:00:00Z',
      },
      permissions: {
        viewDashboard: true,
        createQualification: true,
        editQualification: true,
        deleteQualification: true,
        uploadDj1948: true,
        presentDj1948: true,
        exportReports: true,
        manageUsers: true,
      },
    })
  );
}
