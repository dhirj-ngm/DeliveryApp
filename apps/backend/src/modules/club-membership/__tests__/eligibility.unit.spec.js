import { requireEligibleCart } from "../../../api/store/club-membership/require-eligible-cart"
import { ClubMembershipService } from "../service"

describe("club membership eligibility", () => {
  const now = new Date("2026-12-10T12:00:00Z")

  it.each([
    [null, false],
    [{ status: "pending", expires_at: new Date("2027-01-01") }, false],
    [{ status: "suspended", expires_at: new Date("2027-01-01") }, false],
    [{ status: "approved", expires_at: now }, false],
    [{ status: "approved", expires_at: new Date("2027-01-01") }, true],
  ])("checks membership %j", async (membership, allowed) => {
    const listClubMemberships = jest.fn().mockResolvedValue(
      membership ? [membership] : []
    )
    const service = { listClubMemberships }

    await expect(
      ClubMembershipService.prototype.canShop.call(service, "cus_member", now)
    ).resolves.toBe(allowed)
    expect(listClubMemberships).toHaveBeenCalledWith({ customer_id: "cus_member" })
  })
})

describe("membership checkout guard", () => {
  it.each([
    [undefined, false, false, 401],
    ["cus_member", false, true, 403],
    ["cus_member", true, false, 404],
    ["cus_member", true, true, undefined],
  ])("checks authentication, eligibility and cart ownership", async (
    actorId, eligible, ownsCart, expectedError
  ) => {
    const canShop = jest.fn().mockResolvedValue(eligible)
    const graph = jest.fn().mockResolvedValue({
      data: ownsCart ? [{ id: "cart_test" }] : [],
    })
    const req = {
      auth_context: actorId ? { actor_id: actorId } : undefined,
      params: { id: "cart_test" },
      scope: { resolve: jest.fn().mockReturnValueOnce({ canShop }).mockReturnValueOnce({ graph }) },
    }
    const status = jest.fn().mockReturnValue({ json: jest.fn() })
    const res = { status }
    const next = jest.fn()

    await requireEligibleCart(req, res, next)

    if (expectedError) {
      expect(status).toHaveBeenCalledWith(expectedError)
      expect(next).not.toHaveBeenCalled()
    } else {
      expect(status).not.toHaveBeenCalled()
      expect(next).toHaveBeenCalledTimes(1)
    }

    if (actorId && eligible) {
      expect(graph).toHaveBeenCalledWith({
        entity: "cart",
        fields: ["id"],
        filters: { id: "cart_test", customer_id: actorId },
      })
    } else {
      expect(graph).not.toHaveBeenCalled()
    }
  })
})
