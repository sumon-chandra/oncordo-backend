import { defineRelations } from "drizzle-orm";
import * as schema from "./index.js";

export const relations = defineRelations(schema, (r) => ({
  tenants: {
    memberships: r.many.tenantMemberships(),
    businessProfile: r.one.businessProfiles({
      from: r.tenants.id,
      to: r.businessProfiles.tenantId,
    }),
    serviceCategories: r.many.serviceCategories(),
    services: r.many.services(),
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
  serviceCategories: {
    tenant: r.one.tenants({
      from: r.serviceCategories.tenantId,
      to: r.tenants.id,
    }),
    services: r.many.services(),
  },
  services: {
    tenant: r.one.tenants({
      from: r.services.tenantId,
      to: r.tenants.id,
    }),
    category: r.one.serviceCategories({
      from: r.services.categoryId,
      to: r.serviceCategories.id,
    }),
  },
}));
