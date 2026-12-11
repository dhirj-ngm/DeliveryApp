describe("club staff access", () => {
  let requireClubStaffAccess
  const previousRoles = process.env.CLUB_STAFF_ROLES

  beforeAll(() => {
    process.env.CLUB_STAFF_ROLES = JSON.stringify({
      user_manager: "manager",
      user_kitchen: "kitchen",
      user_membership: "membership",
      user_inventory: "inventory",
      user_packing: "packing",
      user_rider: "rider",
      user_dispatch: "dispatch",
    })
    jest.isolateModules(() => {
      requireClubStaffAccess =
        require("../club-staff-access").requireClubStaffAccess
    })
  })

  afterAll(() => {
    if (previousRoles === undefined) delete process.env.CLUB_STAFF_ROLES
    else process.env.CLUB_STAFF_ROLES = previousRoles
  })

  test.each([
    ["user_manager", "POST", "/admin/club-memberships", true],
    ["user_kitchen", "GET", "/admin/club-order-queue?offset=0", true],
    ["user_inventory", "GET", "/admin/stores?fields=id,name", true],
    ["user_kitchen", "GET", "/admin/modules", true],
    ["user_packing", "GET", "/admin/layouts/sidebar/configuration", true],
    ["user_inventory", "POST", "/admin/stores/store_demo", false],
    ["user_kitchen", "POST", "/admin/layouts/sidebar/configuration", false],
    ["user_packing", "GET", "/admin/layouts/configurations", false],
    ["user_unknown", "GET", "/admin/stores", false],
    ["user_kitchen", "POST", "/admin/club-memberships", false],
    ["user_membership", "GET", "/admin/customers?q=test", true],
    [
      "user_inventory",
      "POST",
      "/admin/inventory-items/item/location-levels/stock",
      true,
    ],
    ["user_inventory", "DELETE", "/admin/stock-locations/stock", false],
    ["user_packing", "POST", "/admin/club-order-queue/order", false],
    ["user_packing", "POST", "/admin/club-order-queue/order/pack", true],
    ["user_kitchen", "POST", "/admin/club-order-queue/order/pack", false],
    ["user_unknown", "GET", "/admin/club-order-queue", false],
    ["user_rider", "GET", "/admin/club-delivery", true],
    ["user_rider", "POST", "/admin/club-delivery", true],
    ["user_rider", "GET", "/admin/orders", false],
    ["user_rider", "POST", "/admin/club-memberships", false],
    ["user_dispatch", "GET", "/admin/club-delivery", true],
    ["user_packing", "POST", "/admin/club-delivery", false],
  ])("checks %s %s %s", async (actorId, method, originalUrl, allowed) => {
    const req = { auth_context: { actor_id: actorId }, method, originalUrl }
    const res = { status: jest.fn().mockReturnValue({ json: jest.fn() }) }
    const next = jest.fn()

    await requireClubStaffAccess(req, res, next)

    expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0)
    if (!allowed) expect(res.status).toHaveBeenCalledWith(403)
  })
  test.each([
    ["kitchen", { status: "draft" }, true],
    ["groceries", { status: "draft" }, false],
    ["kitchen", { status: "draft", title: "Renamed" }, false],
  ])(
    "only allows kitchen availability edits for kitchen products",
    async (department, body, allowed) => {
      const graph = jest
        .fn()
        .mockResolvedValue({ data: [{ metadata: { department } }] })
      const req = {
        auth_context: { actor_id: "user_kitchen" },
        method: "POST",
        originalUrl: "/admin/products/prod_demo",
        body,
        scope: { resolve: () => ({ graph }) },
      }
      const res = { status: jest.fn().mockReturnValue({ json: jest.fn() }) }
      const next = jest.fn()

      await requireClubStaffAccess(req, res, next)

      expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0)
      if (!allowed) expect(res.status).toHaveBeenCalledWith(403)
    },
  )
})
