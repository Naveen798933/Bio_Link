import type { NextFunction, Request, Response } from 'express';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { serverEnv } from '../config/env.js';
import { getRepository } from '../repositories/index.js';
import type { UserRole } from '../types/models.js';

export interface AuthUser {
  id: string;
  email?: string;
  displayName: string;
  roles: UserRole[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

/**
 * Rejects Supabase publishable/secret API keys if passed as a user Bearer token.
 * API keys identify the application, never an authenticated user JWT.
 */
function isSupabaseApiKeyNotUserJwt(token: string): boolean {
  return (
    token.startsWith('sb_publishable_') ||
    token.startsWith('sb_secret_')
  );
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Test harness bypass strictly locked to NODE_ENV === 'test'
    if (serverEnv.nodeEnv === 'test' && req.headers['x-test-user-id']) {
      const testId = String(req.headers['x-test-user-id']);
      const rawRoles = String(req.headers['x-test-roles'] || 'student');
      const roles = rawRoles.split(',').map((r) => r.trim()) as UserRole[];
      const displayName = String(
        req.headers['x-test-user-name'] || 'Test Student'
      );
      const identity = await getRepository().getAuthIdentity(
        testId,
        displayName,
        roles
      );
      if (identity.accountStatus === 'suspended') {
        next();
        return;
      }
      req.authUser = {
        id: testId,
        displayName: identity.displayName,
        roles: identity.roles,
      };
      next();
      return;
    }

    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      next();
      return;
    }

    const token = header.slice(7).trim();
    if (!token || isSupabaseApiKeyNotUserJwt(token)) {
      next();
      return;
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      next();
      return;
    }

    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      next();
      return;
    }

    const userId = data.user.id;
    const displayName =
      (data.user.user_metadata?.full_name as string | undefined) ||
      (data.user.user_metadata?.name as string | undefined) ||
      data.user.email?.split('@')[0] ||
      'Python Learner';

    const identity = await getRepository().getAuthIdentity(
      userId,
      displayName,
      ['student']
    );

    if (identity.accountStatus === 'suspended') {
      next();
      return;
    }

    req.authUser = {
      id: userId,
      email: data.user.email,
      displayName: identity.displayName || displayName,
      roles: identity.roles.length > 0 ? identity.roles : ['student'],
    };
    next();
  } catch {
    next();
  }
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const hasRole = req.authUser.roles.some((role) =>
      allowedRoles.includes(role)
    );
    if (!hasRole) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    next();
  };
}
