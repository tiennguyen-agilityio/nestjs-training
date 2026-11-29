'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { useStartPayment } from '@/hooks/usePayment'
import type { OrderDetail } from '@/types/order'
import {
  getPaymentAction,
  paymentErrorMessage,
  type PaymentAction,
} from '@/utils/order'
import { ServiceError } from '@/utils/query'

export interface OrderRetryPaymentProps {
  order: OrderDetail
}

function RedirectRetry({
  order,
  action,
}: OrderRetryPaymentProps & { action: PaymentAction }) {
  const router = useRouter()
  const { mutateAsync: startPayment, isPending } = useStartPayment()
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleRetry = async () => {
    setError(null)
    try {
      const checkout = await startPayment(order.id)
      setIsRedirecting(true)
      router.replace(checkout.checkoutUrl)
    } catch (caught) {
      const errCode =
        caught instanceof ServiceError ? caught.errors[0]?.errCode : undefined
      setError(paymentErrorMessage(errCode))
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        className="w-full"
        disabled={isPending || isRedirecting}
        onClick={() => void handleRetry()}
      >
        {action === 'complete' ? 'Complete payment' : 'Retry payment'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

const OrderRetryPayment = ({ order }: OrderRetryPaymentProps) => {
  const action = getPaymentAction(order)
  return action ? <RedirectRetry order={order} action={action} /> : null
}

export default OrderRetryPayment
