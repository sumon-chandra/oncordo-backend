import { Router } from "express";
import { requireAuth, requireRole, requireTenant } from "../auth/auth.middleware.js";
import { availabilityBlocksControllers } from "./availability-blocks.controller.js";

const availabilityBlocksRoute = Router();

availabilityBlocksRoute.use(requireAuth, requireTenant, requireRole("OWNER", "ADMIN"));

availabilityBlocksRoute.get("/", availabilityBlocksControllers.listBlocks);
availabilityBlocksRoute.post("/", availabilityBlocksControllers.createBlock);
availabilityBlocksRoute.delete("/:id", availabilityBlocksControllers.deleteBlock);

export default availabilityBlocksRoute;
