import { requireAddressDelivery } from "./store/club-membership/require-address-delivery"
import { requireActiveMembership } from "./store/club-membership/require-active-membership"
import { requireEligibleCart } from "./store/club-membership/require-eligible-cart"
import {
  authenticate,
  configureStoreSearch,
  defineMiddlewares,
  validateAndTransformBody,
} from "@medusajs/framework/http"
import { createDemoRunBody } from "./admin/club-demo-runs/validators"
import { deliveryActionBody } from "./admin/club-delivery/validators"
import { requireClubStaffAccess } from "./admin/_middleware/club-staff-access"
import {
  confirmPackingBody,
  markReadyBody,
} from "./admin/club-order-queue/validators"
import { reviewMembershipBody } from "./admin/club-memberships/validators"

// The product index declares filterable `status` and `sales_channel_ids`, so
// the route narrows it to published products in the key's sales channels.
export default defineMiddlewares({
  routes: [
    {
      matcher: "/admin/{*splat}",
      middlewares: [requireClubStaffAccess],
    },
    {
      method: ["GET"],
      matcher: "/admin/club-demo-runs",
      middlewares: [authenticate("user", ["session", "bearer"])],
    },
    {
      method: ["POST"],
      matcher: "/admin/club-demo-runs",
      middlewares: [
        authenticate("user", ["session", "bearer"]),
        validateAndTransformBody(createDemoRunBody),
      ],
    },
    {
      method: ["GET"],
      matcher: "/admin/club-delivery",
      middlewares: [authenticate("user", ["session", "bearer"])],
    },
    {
      method: ["POST"],
      matcher: "/admin/club-delivery",
      middlewares: [
        authenticate("user", ["session", "bearer"]),
        validateAndTransformBody(deliveryActionBody),
      ],
    },
    {
      method: ["GET"],
      matcher: "/admin/club-order-queue",
      middlewares: [authenticate("user", ["session", "bearer"])],
    },
    {
      method: ["POST"],
      matcher: "/admin/club-order-queue/:id/pack",
      middlewares: [
        authenticate("user", ["session", "bearer"]),
        validateAndTransformBody(confirmPackingBody),
      ],
    },
    {
      method: ["POST"],
      matcher: "/admin/club-order-queue/:id",
      middlewares: [
        authenticate("user", ["session", "bearer"]),
        validateAndTransformBody(markReadyBody),
      ],
    },
    {
      method: ["GET"],
      matcher: "/admin/club-memberships",
      middlewares: [authenticate("user", ["session", "bearer"])],
    },
    {
      method: ["POST"],
      matcher: "/admin/club-memberships",
      middlewares: [
        authenticate("user", ["session", "bearer"]),
        validateAndTransformBody(reviewMembershipBody),
      ],
    },
    {
      method: ["POST"],
      matcher: "/store/carts/:id/complete",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        requireEligibleCart,
        requireAddressDelivery,
      ],
    },
    {
      method: ["GET"],
      matcher: "/store/club-delivery-estimate",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        requireActiveMembership,
      ],
    },
    {
      method: ["GET"],
      matcher: "/store/club-delivery/:id",
      middlewares: [authenticate("customer", ["session", "bearer"])],
    },
    {
      method: ["GET"],
      matcher: "/store/club-membership",
      middlewares: [authenticate("customer", ["session", "bearer"])],
    },
    {
      method: ["GET", "HEAD"],
      matcher: /^\/store\/(products|product-categories|collections)(\/|$)/,
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        requireActiveMembership,
      ],
    },
    {
      method: ["POST"],
      matcher: "/store/search",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        requireActiveMembership,
        configureStoreSearch({
          allowed_indexes: {
            product: true,
          },
        }),
      ],
    },
  ],
})
