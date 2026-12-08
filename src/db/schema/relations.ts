import { relations } from "drizzle-orm/_relations";
import { tenantMemberships } from "./tenant-membership";
import { users } from "./users";
import { tenants } from "./tenants";

export const tenantMembershipRelations = relations(
  tenantMemberships,
  ({ one }) => ({
    user: one(users, {
      fields: [tenantMemberships.userId],
      references: [users.id],
    }),
    tenant: one(tenants, {
      fields: [tenantMemberships.tenantId],
      references: [tenants.id],
    }),
  }),
);
