import type {
  businessProfiles,
  businessTypeEnum,
  tenantMemberships,
  tenantRoleEnum,
  tenants,
  userRole,
} from "../../db/schema/index.js";
import type { auth } from "./auth.config.js";

export type AuthSessionData = typeof auth.$Infer.Session;
export type AuthUser = AuthSessionData["user"];
export type AuthSession = AuthSessionData["session"];
export type UserRole = (typeof userRole.enumValues)[number];
export type TenantRole = (typeof tenantRoleEnum.enumValues)[number];
export type BusinessType = (typeof businessTypeEnum.enumValues)[number];
export type TenantRecord = typeof tenants.$inferSelect;
export type TenantMembershipRecord = typeof tenantMemberships.$inferSelect;
export type BusinessProfileRecord = typeof businessProfiles.$inferSelect;

export interface OnboardingBusinessProfilePayload {
  displayName?: string;
  businessType?: BusinessType;
  description?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  email?: string;
  phone?: string;
  website?: string;
}

export interface RegisterWithTenantPayload {
  name: string;
  email: string;
  password: string;
  tenantName: string;
  tenantSlug?: string;
  image?: string;
  rememberMe?: boolean;
  businessProfile?: OnboardingBusinessProfilePayload;
}

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
  callbackURL?: string;
}

export interface GoogleIdTokenPayload {
  token: string;
  nonce?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
}

export interface GoogleSignInPayload {
  callbackURL?: string;
  newUserCallbackURL?: string;
  errorCallbackURL?: string;
  disableRedirect?: boolean;
  idToken?: GoogleIdTokenPayload;
  scopes?: string[];
  requestSignUp?: boolean;
  loginHint?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      session?: AuthSession;
      tenant?: TenantRecord;
      tenantMembership?: TenantMembershipRecord;
    }
  }
}
