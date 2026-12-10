import { randomUUID } from "node:crypto"
import type {
  AuthorizePaymentInput,
  CancelPaymentInput,
  CapturePaymentInput,
  DeletePaymentInput,
  GetPaymentStatusInput,
  InitiatePaymentInput,
  RefundPaymentInput,
  RetrievePaymentInput,
  UpdatePaymentInput,
} from "@medusajs/framework/types"
import {
  AbstractPaymentProvider,
  PaymentActions,
  PaymentSessionStatus,
} from "@medusajs/framework/utils"

export class ClubCashPaymentService extends AbstractPaymentProvider {
  static identifier = "club-cash"

  constructor(container: Record<string, unknown>) {
    super(container)
  }

  async initiatePayment(_: InitiatePaymentInput) {
    const id = randomUUID()
    return { id, data: { id, status: PaymentSessionStatus.PENDING } }
  }

  async authorizePayment({ data }: AuthorizePaymentInput) {
    const status = PaymentSessionStatus.AUTHORIZED
    return { status, data: { ...data, status } }
  }

  async getPaymentStatus({ data }: GetPaymentStatusInput) {
    const status = data?.status
    return {
      status:
        status === PaymentSessionStatus.AUTHORIZED ||
        status === PaymentSessionStatus.CAPTURED ||
        status === PaymentSessionStatus.CANCELED
          ? status
          : PaymentSessionStatus.PENDING,
    }
  }

  async capturePayment({ data }: CapturePaymentInput) {
    return { data: { ...data, status: PaymentSessionStatus.CAPTURED } }
  }

  async cancelPayment({ data }: CancelPaymentInput) {
    return { data: { ...data, status: PaymentSessionStatus.CANCELED } }
  }

  async deletePayment({ data }: DeletePaymentInput) {
    return { data }
  }

  async refundPayment({ data }: RefundPaymentInput) {
    return { data }
  }

  async retrievePayment({ data }: RetrievePaymentInput) {
    return { data }
  }

  async updatePayment({ data }: UpdatePaymentInput) {
    return { data }
  }

  async getWebhookActionAndData() {
    return { action: PaymentActions.NOT_SUPPORTED }
  }
}
