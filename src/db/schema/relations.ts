import { defineRelations } from "drizzle-orm";
import * as schema from "./index.js";

export const relations = defineRelations(schema, (r) => ({
  tenants: {
    memberships: r.many.tenantMemberships(),
    businessProfile: r.one.businessProfiles({
      from: r.tenants.id,
      to: r.businessProfiles.tenantId,
    }),
  },
  users: {
    memberships: r.many.tenantMemberships(),
  },
  tenantMemberships: {
    user: r.one.users({
      from: r.tenantMemberships.userId,
      to: r.users.id,
    }),
    tenant: r.one.tenants({
      from: r.tenantMemberships.tenantId,
      to: r.tenants.id,
    }),
  },
  businessProfiles: {
    tenant: r.one.tenants({
      from: r.businessProfiles.tenantId,
      to: r.tenants.id,
    }),
  },
}));
