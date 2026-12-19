import type { IncomingHttpHeaders } from "node:http";
import status from "http-status";
import { isAPIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import envConfigs from "../../configs/env-configs.js";
import AppError, { type ErrorCode } from "../../utilities/app-error.js";
import { auth } from "./auth.config.js";
import type {
  GoogleSignInPayload,
  LoginPayload,
  RegisterWithTenantPayload,
} from "./auth.interface.js";

const toAppError = (err: unknown): never => {
  if (isAPIError(err)) {
    const statusCode =
      typeof err.statusCode === "number" ? err.statusCode : status.BAD_REQUEST;

    let code: ErrorCode = "AUTH_FAILED";
    if (statusCode === status.UNPROCESSABLE_ENTITY) {
      code = "EMAIL_CONFLICT";
    } else if (statusCode === status.CONFLICT) {
      code = "CONFLICT";
    } else if (statusCode === status.NOT_FOUND) {
      code = "NOT_FOUND";
    } else if (statusCode === status.UNAUTHORIZED) {
      code = "UNAUTHORIZED";
    } else if (statusCode === status.FORBIDDEN) {
      code = "FORBIDDEN";
    } else if (statusCode === status.BAD_REQUEST) {
      code = "VALIDATION_ERROR";
    }

    throw new AppError({
      statusCode,
      message: err.message || "Authentication failed.",
      code,
    });
  }

  throw err;
};

const registerWithTenant = async (
  payload: RegisterWithTenantPayload,
  reqHeaders: IncomingHttpHeaders,
) => {
  if (
    !payload?.name ||
    !payload?.email ||
    !payload?.password ||
    !payload?.tenantName
  ) {
    throw new AppError({
      statusCode: status.BAD_REQUEST,
      message: "name, email, password, and tenantName are required.",
      code: "VALIDATION_ERROR",
    });
  }

  try {
    return await auth.api.signUpWithTenant({
      body: {
        name: payload.name,
        email: payload.email,
        password: payload.password,
        image: payload.image,
        tenantName: payload.tenantName,
        tenantSlug: payload.tenantSlug,
        tenantDescription: payload.tenantDescription,
        timezone: payload.timezone,
        rememberMe: payload.rememberMe,
      },
      headers: fromNodeHeaders(reqHeaders),
      returnHeaders: true,
    });
  } catch (err) {
    return toAppError(err);
  }
};

const login = async (
  payload: LoginPayload,
  reqHeaders: IncomingHttpHeaders,
) => {
  if (!payload?.email || !payload?.password) {
    throw new AppError({
      statusCode: status.BAD_REQUEST,
      message: "email and password are required.",
      code: "VALIDATION_ERROR",
    });
  }

  try {
    return await auth.api.signInEmail({
      body: {
        email: payload.email,
        password: payload.password,
        rememberMe: payload.rememberMe,
        callbackURL: payload.callbackURL,
      },
      headers: fromNodeHeaders(reqHeaders),
      returnHeaders: true,
    });
  } catch (err) {
    return toAppError(err);
  }
};

const signInWithGoogle = async (
  payload: GoogleSignInPayload | undefined,
  reqHeaders: IncomingHttpHeaders,
) => {
  if (!envConfigs.google.clientID || !envConfigs.google.clientSecret) {
    throw AppError.internal("Google OAuth credentials are not configured.");
  }

  try {
    return await auth.api.signInSocial({
      body: {
        provider: "google",
        callbackURL: payload?.callbackURL || envConfigs.clientUrl,
        newUserCallbackURL: payload?.newUserCallbackURL,
        errorCallbackURL: payload?.errorCallbackURL,
        disableRedirect: payload?.disableRedirect ?? true,
        idToken: payload?.idToken,
        scopes: payload?.scopes,
        requestSignUp: payload?.requestSignUp,
        loginHint: payload?.loginHint,
      },
      headers: fromNodeHeaders(reqHeaders),
      returnHeaders: true,
    });
  } catch (err) {
    return toAppError(err);
  }
};

const logout = async (reqHeaders: IncomingHttpHeaders) => {
  try {
    return await auth.api.signOut({
      headers: fromNodeHeaders(reqHeaders),
      returnHeaders: true,
    });
  } catch (err) {
    return toAppError(err);
  }
};

const getCurrentSession = async (reqHeaders: IncomingHttpHeaders) => {
  const result = await auth.api.getSession({
    headers: fromNodeHeaders(reqHeaders),
  });

  if (!result) {
    throw AppError.unauthorized("Authentication required.");
  }

  return result;
};

export const authServices = {
  registerWithTenant,
  login,
  signInWithGoogle,
  logout,
  getCurrentSession,
};
