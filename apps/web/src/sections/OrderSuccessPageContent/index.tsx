'use client'

import Image from 'next/image'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@clerk/nextjs'
import { useEffect, useRef, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  CircleHelp,
  Clock,
  Download,
  MapPin,
  Share2,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'

import Loading from '@/components/Loading'
import { Button } from '@/components/ui/button'
import { NOTICE_MESSAGES } from '@/constants/messages'
import { ORDER_SUCCESS_COUNTDOWN_TICK_MS } from '@/constants/order'
import { orderSuccessPath, ROUTES } from '@/constants/routes'
import { useNow } from '@/hooks/useNow'
import { useOrderDetail } from '@/hooks/useOrder'
import { useCapturePayment } from '@/hooks/usePayment'
import OrderSuccessPayment from '@/sections/OrderSuccessPayment'
import { useCartStore } from '@/store/useCartStore'
import type { OrderDetail, PlacedOrder, PlacedOrderItem } from '@/types/order'
import { formatPrice } from '@/utils/common'
import {
  getOrderSuccessHeadingKind,
  getOrderSuccessPaymentView,
  getPayByCountdown,
  isPlacedOrder,
  type OrderSuccessHeadingKind,
} from '@/utils/order'
import { cn } from '@/utils/styles'
import { OrderPaymentStatus } from '@repo/constants'
import { ServiceError } from '@/utils/query'

const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'short' })
const dayFormatter = new Intl.DateTimeFormat('en-US', { day: '2-digit' })
const weekdayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'long' })

const isAwaitingPayment = (order: OrderDetail): boolean =>
  order.paymentStatus === OrderPaymentStatus.PENDING ||
  order.paymentStatus === OrderPaymentStatus.FAILED

const PRIMARY_ICON = 'bg-primary text-primary-foreground'

const HEADINGS: Record<
  OrderSuccessHeadingKind,
  { title: string; subtitle: string; Icon: LucideIcon; iconClassName: string }
> = {
  confirmed: {
    title: 'Order Confirmed',
    subtitle: NOTICE_MESSAGES.ORDER_SUCCESS.THANK_YOU,
    Icon: Check,
    iconClassName: PRIMARY_ICON,
  },
  confirming: {
    title: 'Order Placed',
    subtitle: NOTICE_MESSAGES.ORDER_SUCCESS.CONFIRMING,
    Icon: Clock,
    iconClassName: PRIMARY_ICON,
  },
  actionNeeded: {
    title: 'Order Placed',
    subtitle: NOTICE_MESSAGES.ORDER_SUCCESS.ACTION_NEEDED,
    Icon: TriangleAlert,
    iconClassName: 'bg-(--warning) text-primary-foreground',
  },
  closed: {
    title: 'Order Placed',
    subtitle: NOTICE_MESSAGES.ORDER_SUCCESS.CLOSED,
    Icon: Clock,
    iconClassName: 'bg-surface-container-high text-on-surface-variant',
  },
  placed: {
    title: 'Order Placed',
    subtitle: NOTICE_MESSAGES.ORDER_SUCCESS.THANK_YOU,
    Icon: Check,
    iconClassName: PRIMARY_ICON,
  },
}

const OrderSummaryUnavailable = () => {
  const router = useRouter()

  return (
    <div className="mx-auto max-w-3xl px-4 py-20 text-center md:px-6">
      <h1 className="text-4xl font-semibold text-on-surface">
        Order Summary Unavailable
      </h1>
      <p className="mt-4 text-on-surface-variant">
        We could not find your order summary. Continue shopping to place a new
        order.
      </p>
      <Button
        className="mt-8 w-auto px-8"
        onClick={() => router.push(ROUTES.HOME)}
      >
        Continue Shopping
      </Button>
    </div>
  )
}

interface OrderSuccessSummaryProps {
  order: PlacedOrder
  headingKind: OrderSuccessHeadingKind
  payment?: ReactNode
}

const OrderSuccessSummary = ({
  order,
  headingKind,
  payment,
}: OrderSuccessSummaryProps) => {
  const router = useRouter()
  const { clearItemSnapshots } = useCartStore()

  const {
    orderNumber,
    recipientName,
    addressLine,
    ward,
    district,
    city,
    postalCode,
    shippingMethodName,
    shippingFee,
    subTotal,
    totalAmount,
    createdAt,
    items,
    tax,
  } = order

  const addressLines = Object.entries({
    addressLine,
    ward,
    district,
    city,
    postalCode,
  }).filter(([, value]) => Boolean(value))
  const orderDate = new Date(createdAt)
  const monthLabel = monthFormatter.format(orderDate)
  const dayLabel = dayFormatter.format(orderDate)
  const weekdayLabel = weekdayFormatter.format(orderDate).toUpperCase()
  const heading = HEADINGS[headingKind]
  const HeadingIcon = heading.Icon

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
      <div className="mx-auto max-w-3xl text-center">
        <div
          className={cn(
            'mx-auto flex size-18 items-center justify-center rounded-full shadow-md',
            heading.iconClassName,
          )}
        >
          <div className="flex size-8 items-center justify-center rounded-full border-2 border-current">
            <HeadingIcon className="size-5" aria-hidden />
          </div>
        </div>
        <h1 className="mt-6 text-5xl font-semibold text-on-surface md:text-6xl">
          {heading.title}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-on-surface-variant">
          {heading.subtitle}
        </p>
        <p className="mx-auto mt-3 inline-flex rounded-full bg-primary/10 px-4 py-1 text-xs font-semibold tracking-[0.12em] text-primary uppercase">
          Order ID: {orderNumber}
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="rounded-2xl bg-surface-container-low p-7">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-primary uppercase">
            Your Selection
          </p>
          <div className="mt-2 flex items-center justify-between">
            <h2 className="text-3xl font-semibold text-on-surface">
              Review Order
            </h2>
          </div>
          <div className="mt-7 space-y-5">
            {items.map((item: PlacedOrderItem) => (
              <article
                key={item.id}
                className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 sm:flex sm:justify-between sm:gap-4"
              >
                <div className="contents sm:flex sm:min-w-0 sm:items-center sm:gap-3">
                  <div className="relative row-span-2 size-16 shrink-0 overflow-hidden rounded-2xl bg-surface">
                    <Image
                      src={item.productImage}
                      alt={item.productName}
                      fill
                      className="object-cover"
                      sizes="64px"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-md font-semibold text-on-surface sm:line-clamp-1">
                      {item.productName}
                    </p>
                    <p className="truncate text-sm text-on-surface-variant">
                      {item.variantName}
                    </p>
                  </div>
                </div>
                <div className="col-start-2 flex items-baseline justify-between gap-2 sm:block sm:shrink-0 sm:text-right">
                  <p className="text-lg font-semibold text-on-surface">
                    {formatPrice(item.lineTotal)}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Qty: {item.quantity}
                  </p>
                </div>
              </article>
            ))}
          </div>

          <div className="mt-8 space-y-2 border-t border-outline-variant/70 pt-5 text-sm">
            <div className="flex items-center justify-between text-on-surface-variant">
              <span>Subtotal</span>
              <span>{formatPrice(subTotal)}</span>
            </div>
            <div className="flex items-center justify-between text-on-surface-variant">
              <span>Tax</span>
              <span>{formatPrice(tax)}</span>
            </div>
            <div className="flex items-center justify-between text-on-surface-variant">
              <span>Shipping ({shippingMethodName ?? 'Shipping'})</span>
              <span>{formatPrice(shippingFee)}</span>
            </div>
            <div className="flex items-center justify-between text-lg font-semibold text-on-surface">
              <span>Total Amount</span>
              <span className="text-primary">{formatPrice(totalAmount)}</span>
            </div>
          </div>
        </section>

        <div className="space-y-4">
          {payment}
          <section className="rounded-2xl bg-surface-container-low p-6">
            <h3 className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              Delivery Address
            </h3>
            <div className="mt-3 flex gap-2">
              <MapPin
                className="mt-1 size-4 shrink-0 text-primary"
                aria-hidden
              />
              <div>
                <p className="font-semibold text-on-surface">{recipientName}</p>
                {addressLines.map(([field, value]) => (
                  <p key={field} className="text-sm text-on-surface-variant">
                    {value}
                  </p>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-surface-container-low p-6">
            <h3 className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              Order Date
            </h3>
            <div className="mt-2 flex items-start justify-between align-center gap-4 sm:ml-4">
              <div className="text-on-surface text-center">
                <p className="text-4xl font-semibold leading-none">
                  {monthLabel}
                </p>
                <p className="mt-1 text-4xl font-semibold leading-none">
                  {dayLabel}
                </p>
                <p className="mt-1 text-[10px] font-semibold tracking-[0.16em] text-on-surface-variant uppercase">
                  {weekdayLabel}
                </p>
              </div>
              <p className="text-sm text-on-surface-variant min-h-full border-l-2 pl-4 sm:ml-6 sm:pl-8">
                Your beans are being prepared for roasting to ensure maximum
                freshness upon arrival.
              </p>
            </div>
          </section>

          <Button
            className=" w-full rounded-full text-base"
            onClick={() => {
              clearItemSnapshots()
              router.push(ROUTES.HOME)
            }}
          >
            Continue Shopping
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-sm text-on-surface-variant">
        <button
          disabled
          type="button"
          className="coming-soon inline-flex items-center gap-2 opacity-50 transition-colors"
        >
          <Download className="size-4" aria-hidden />
          Download Invoice
        </button>
        <button
          disabled
          type="button"
          className="coming-soon inline-flex items-center gap-2 opacity-50 transition-colors"
        >
          <Share2 className="size-4" aria-hidden />
          Share Experience
        </button>
        <button
          disabled
          type="button"
          className="coming-soon inline-flex items-center gap-2 opacity-50 transition-colors"
        >
          <CircleHelp className="size-4" aria-hidden />
          Contact Roaster
        </button>
      </div>
    </div>
  )
}

/** The webhook also captures, but it may not reach a local API. */
const useCaptureOnPayPalReturn = (
  orderId: string,
  paypalToken: string | null,
) => {
  const router = useRouter()
  const { isLoaded, isSignedIn } = useAuth()
  const { mutateAsync: capture } = useCapturePayment()
  const sentRef = useRef<string | null>(null)

  useEffect(() => {
    // A full page load from PayPal: without a session the capture has no token.
    if (!paypalToken || !isLoaded || !isSignedIn) return
    if (sentRef.current === paypalToken) return
    sentRef.current = paypalToken
    void capture(orderId).then(
      ({ paymentStatus }) =>
        router.replace(
          orderSuccessPath(orderId, undefined, {
            confirming: paymentStatus === OrderPaymentStatus.PENDING,
          }),
        ),
      (error: unknown) => {
        const errCode =
          error instanceof ServiceError ? error.errors[0]?.errCode : undefined
        router.replace(orderSuccessPath(orderId, errCode ?? 'unknown'))
      },
    )
  }, [capture, isLoaded, isSignedIn, orderId, paypalToken, router])
}

const OrderSuccessFromApi = ({
  orderId,
  hasSessionId,
  paymentError,
  paypalToken,
}: {
  orderId: string
  hasSessionId: boolean
  paymentError: string | null
  paypalToken: string | null
}) => {
  useCaptureOnPayPalReturn(orderId, paypalToken)
  const {
    order,
    isLoading,
    isError,
    isNotFound,
    errorMessage,
    refetch,
    isPollExhausted,
  } = useOrderDetail(orderId, {
    pollWhile: (current) => hasSessionId && isAwaitingPayment(current),
  })
  const view = order
    ? getOrderSuccessPaymentView({
        order,
        hasSessionId,
        paymentError,
        isPollExhausted: isPollExhausted ?? false,
      })
    : null
  const now = useNow(ORDER_SUCCESS_COUNTDOWN_TICK_MS, view?.showRetry ?? false)

  if (isLoading) return <Loading size="lg" label="Loading order" />

  if (isNotFound && !order) return <OrderSummaryUnavailable />

  if (isError && !order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center md:px-6">
        <p className="text-on-surface-variant">{errorMessage}</p>
        <Button className="mt-6 w-auto px-8" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    )
  }

  if (!order || !view) return <OrderSummaryUnavailable />

  const isExpired = getPayByCountdown(order.expiresAt, now)?.isExpired ?? false

  return (
    <OrderSuccessSummary
      order={order}
      headingKind={getOrderSuccessHeadingKind(view, isExpired)}
      payment={
        <OrderSuccessPayment
          order={order}
          hasSessionId={hasSessionId}
          paymentError={paymentError}
          isPollExhausted={isPollExhausted ?? false}
        />
      }
    />
  )
}

const OrderSuccessPageContent = () => {
  const searchParams = useSearchParams()
  const { itemSnapshots: snapshot } = useCartStore()
  const orderId = searchParams.get('orderId')
  const paypalToken =
    searchParams.get('payment') === 'cancelled'
      ? null
      : searchParams.get('token')

  if (orderId) {
    return (
      <OrderSuccessFromApi
        orderId={orderId}
        hasSessionId={
          Boolean(searchParams.get('session_id')) ||
          Boolean(paypalToken) ||
          searchParams.get('payment') === 'pending'
        }
        paymentError={searchParams.get('paymentError')}
        paypalToken={paypalToken}
      />
    )
  }

  if (!isPlacedOrder(snapshot)) return <OrderSummaryUnavailable />

  // The snapshot path has no Payment card, so it never asks for a payment.
  return (
    <OrderSuccessSummary
      order={snapshot}
      headingKind={
        snapshot.paymentStatus === OrderPaymentStatus.PAID
          ? 'confirmed'
          : 'placed'
      }
    />
  )
}

export default OrderSuccessPageContent
