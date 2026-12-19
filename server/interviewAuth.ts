import { NextFunction, Request, Response } from "express";

export interface AuthedRequest extends Request {
  authUid?: string;
  isLocalUser?: boolean;
  emailVerified?: boolean;
}

export interface TokenVerifier {
  verifyIdToken: (idToken: string) => Promise<{ uid: string; email_verified?: boolean }>;
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== "string") return null;
  const match = /^\s*Bearer\s+(.+)\s*$/i.exec(authHeader);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function mapFirebaseTokenError(err: unknown): { code: string; error: string } {
  const rawCode =
    err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code || "") : "";
  if (rawCode === "auth/id-token-expired") {
    return {
      code: "TOKEN_EXPIRED",
      error: "Firebase authentication token has expired. Sign in with Google again or retry to refresh.",
    };
  }
  if (rawCode === "auth/id-token-revoked") {
    return {
      code: "TOKEN_REVOKED",
      error: "Firebase authentication session was revoked. Sign in with Google again.",
    };
  }
  return {
    code: "INVALID_TOKEN",
    error: "Invalid Firebase authentication token. Sign in with Google to use AI interview endpoints.",
  };
}

export function createRequireFirebaseAuth(options: {
  verifier: TokenVerifier;
  allowLocalApi: boolean;
}) {
  return async function requireFirebaseAuth(
    req: AuthedRequest,
    res: Response,
    next: NextFunction
  ) {
    const authHeader = req.headers.authorization;
    if (authHeader && /^\s*Bearer\b/i.test(authHeader)) {
      const idToken = extractBearerToken(authHeader);
      if (!idToken) {
        return res.status(401).json({
          error: "Missing Bearer token in Authorization header.",
          code: "MISSING_TOKEN",
        });
      }
      try {
        const decoded = await options.verifier.verifyIdToken(idToken);
        if (!decoded?.uid) {
          return res.status(401).json({
            error: "Invalid Firebase authentication token payload.",
            code: "INVALID_TOKEN",
          });
        }
        req.authUid = decoded.uid;
        req.isLocalUser = false;
        req.emailVerified = decoded.email_verified === true;
        return next();
      } catch (err) {
        const mapped = mapFirebaseTokenError(err);
        return res.status(401).json(mapped);
      }
    }

    const localUid = req.header("x-local-candidate-id")?.trim();
    if (
      options.allowLocalApi &&
      localUid &&
      /^local_[a-zA-Z0-9_]{3,80}$/.test(localUid)
    ) {
      req.authUid = localUid;
      req.isLocalUser = true;
      return next();
    }

    return res.status(401).json({
      error: "Authentication required. Sign in with Google to use AI interview endpoints.",
      code: "AUTH_REQUIRED",
    });
  };
}
