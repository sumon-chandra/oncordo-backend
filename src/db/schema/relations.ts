import { defineRelations } from "drizzle-orm";
import * as schema from "./index.js";

export const relations = defineRelations(schema, (r) => ({
  tenants: {
    memberships: r.many.tenantMemberships(),
    bookingPolicy: r.one.bookingPolicies({
      from: r.tenants.id,
      to: r.bookingPolicies.tenantId,
    }),
    availabilities: r.many.businessAvailabilities(),
    availabilityBlocks: r.many.availabilityBlocks(),
    bookings: r.many.bookings(),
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
  bookingPolicies: {
    tenant: r.one.tenants({
      from: r.bookingPolicies.tenantId,
      to: r.tenants.id,
    }),
  },
  businessAvailabilities: {
    tenant: r.one.tenants({
      from: r.businessAvailabilities.tenantId,
      to: r.tenants.id,
    }),
  },
  availabilityBlocks: {
    tenant: r.one.tenants({
      from: r.availabilityBlocks.tenantId,
      to: r.tenants.id,
    }),
  },
  bookings: {
    tenant: r.one.tenants({
      from: r.bookings.tenantId,
      to: r.tenants.id,
    }),
  },
}));
