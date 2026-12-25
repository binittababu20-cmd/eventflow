import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AuthUser, UserRole } from '../shared/types.ts';
import { verifyActiveSessionUser } from './database.ts';

const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  return process.env.JWT_SECRET?.trim() || EPHEMERAL_JWT_SECRET;
}

export const SESSION_COOKIE_NAME = 'ef_session';

export interface JwtClaims {
  sub: string;
  role: UserRole;
  sessionId: string;
}

export interface RoleAuthedRequest extends Request {
  authUser?: AuthUser;
  userUid?: string;
}

export function signAuthToken(user: AuthUser): string {
  const claims: JwtClaims = {
    sub: user.id,
    role: user.role,
    sessionId: user.sessionId,
  };
  return jwt.sign(claims, getJwtSecret(), { expiresIn: '24h' });
}

export function verifyAuthToken(token: string): JwtClaims | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as Partial<JwtClaims>;
    if (
      typeof decoded.sub === 'string' &&
      (decoded.role === 'admin' || decoded.role === 'member') &&
      typeof decoded.sessionId === 'string'
    ) {
      return decoded as JwtClaims;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const k = part.slice(0, eqIdx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return null;
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAgeSec = 24 * 60 * 60;
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: Response): void {
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function isOriginTrustedForCookieMutation(req: Request): boolean {
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    return Boolean(hostHeader && originHost === hostHeader);
  } catch {
    return false;
  }
}

export function extractAuthUserFromRequest(req: Request): AuthUser | null {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let cameFromCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else {
    token = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
    cameFromCookie = Boolean(token);
  }

  if (!token) return null;

  if (cameFromCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    if (!isOriginTrustedForCookieMutation(req)) {
      return null;
    }
  }

  const claims = verifyAuthToken(token);
  if (!claims) return null;

  const user = verifyActiveSessionUser(claims.sessionId, claims.sub);
  if (!user || user.role !== claims.role) return null;

  return user;
}

export function requireBackendAuth(req: RoleAuthedRequest, res: Response, next: NextFunction): void {
  const user = extractAuthUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  req.userUid = user.id;
  res.setHeader('X-Session-Id', user.sessionId);
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: RoleAuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error:
          allowedRoles.includes('admin') && req.authUser.role !== 'admin'
            ? 'Forbidden: Administrator access is required for this action.'
            : 'Forbidden: You do not have permission to access this resource.',
      });
      return;
    }
    next();
  };
}
