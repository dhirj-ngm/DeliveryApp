import { requireAddressDelivery } from "../require-address-delivery"

test.each([
  ["12 Club Road", "shipping", true],
  ["12 Club Road", "pickup", false],
  ["", "shipping", false],
  ["12 Club Road", undefined, false],
])(
  "validates the address %j and fulfillment type %j",
  async (address, type, allowed) => {
    const graph = jest
      .fn()
      .mockResolvedValueOnce({
        data: [
          {
            shipping_address: { address_1: address },
            shipping_methods: [{ shipping_option_id: "so_demo" }],
          },
        ],
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: "so_demo",
            service_zone: { fulfillment_set: { type } },
          },
        ],
      })
    const req = {
      params: { id: "cart_demo" },
      scope: { resolve: () => ({ graph }) },
    }
    const res = { status: jest.fn().mockReturnValue({ json: jest.fn() }) }
    const next = jest.fn()

    await requireAddressDelivery(req, res, next)

    expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0)
    if (!allowed) expect(res.status).toHaveBeenCalledWith(400)
  },
)
