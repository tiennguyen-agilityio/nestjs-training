import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  DiscountType,
  ProductStatus,
  ProductUnit,
  RoastLevel,
} from '@repo/constants'

import { ProductPurchasePanel } from '@/components/ProductPurchasePanel'
import {
  API_FALLBACK_ERRORS,
  NOTICE_MESSAGES,
  SUCCESS_MESSAGES,
} from '@/constants/messages'
import { ROUTES } from '@/constants/routes'
import { useCart, type UseCartResult } from '@/hooks/useCart'
import type { CartItem } from '@/types/cart'
import type { Product } from '@/types/product'
import { CART_LINE_MAX_QUANTITY } from '@/utils/cart'

jest.mock('next/navigation', () => ({ useRouter: jest.fn() }))
jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}))
jest.mock('@/hooks/useCart', () => ({ useCart: jest.fn() }))

const push = jest.fn()
const addItem = jest.fn()

const cartLine = (quantity: number): CartItem => ({
  id: 'v1',
  variantId: 'v1',
  productId: 'p1',
  name: 'Colombia Huila',
  meta: 'Medium',
  imageUrl: '',
  unitPrice: 14,
  quantity,
})

const mockCart = (
  items: CartItem[],
  { isServerCart = false, isLoading = false } = {},
) =>
  jest.mocked(useCart).mockReturnValue({
    addItem,
    items,
    isServerCart,
    isLoading,
  } as unknown as UseCartResult)

const guestCart = (items: CartItem[], isLoading = false) =>
  mockCart(items, { isLoading })

const product = (stockQuantity = 5): Product => ({
  id: 'p1',
  categoryId: 'c1',
  name: 'Colombia Huila',
  description: 'Balanced and sweet.',
  roastLevel: RoastLevel.MEDIUM,
  isOrganic: false,
  isFairTrade: false,
  status: ProductStatus.ACTIVE,
  tastingNotes: 'Caramel',
  origin: 'Huila, Colombia',
  processingMethod: 'Washed',
  variants: [
    {
      id: 'v1',
      size: 250,
      unit: ProductUnit.G,
      name: '250g',
      price: 14,
      discountType: null,
      discountValue: null,
      stockQuantity,
    },
  ],
  images: [],
  createdAt: null,
  updatedAt: null,
  deletedAt: null,
})

describe('ProductPurchasePanel', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(useRouter).mockReturnValue({
      push,
    } as unknown as ReturnType<typeof useRouter>)
    mockCart([], { isServerCart: true })
  })

  it('signed in: adds through the API, toasts and goes to the cart', async () => {
    const user = userEvent.setup()
    addItem.mockResolvedValue({ ok: true })
    render(<ProductPurchasePanel product={product()} />)

    await user.click(screen.getByRole('button', { name: 'Increase quantity' }))
    await user.click(screen.getByRole('button', { name: 'Add to Cart' }))

    expect(addItem).toHaveBeenCalledWith(
      expect.objectContaining({
        variantId: 'v1',
        productId: 'p1',
        quantity: 2,
      }),
    )
    await waitFor(() => expect(push).toHaveBeenCalledWith(ROUTES.CART))
    expect(jest.mocked(toast.success)).toHaveBeenCalledWith('Added to cart', {
      description: '2 × Colombia Huila',
    })
  })

  it('signed in: shows the API error and stays', async () => {
    const user = userEvent.setup()
    addItem.mockResolvedValue({
      ok: false,
      error: 'Only 3 left for this variant',
    })
    render(<ProductPurchasePanel product={product()} />)

    await user.click(screen.getByRole('button', { name: 'Add to Cart' }))

    await waitFor(() =>
      expect(jest.mocked(toast.error)).toHaveBeenCalledWith(
        'Only 3 left for this variant',
      ),
    )
    expect(push).not.toHaveBeenCalled()
  })

  it('disables Add to Cart when out of stock', () => {
    render(<ProductPurchasePanel product={product(0)} />)

    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeDisabled()
  })

  it('re-enables Add to Cart when adding throws', async () => {
    const user = userEvent.setup()
    addItem.mockRejectedValue(new Error('token failed'))
    render(<ProductPurchasePanel product={product()} />)

    await user.click(screen.getByRole('button', { name: 'Add to Cart' }))

    await waitFor(() =>
      expect(jest.mocked(toast.error)).toHaveBeenCalledWith(
        API_FALLBACK_ERRORS.CART_ADD,
      ),
    )
    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeEnabled()
    expect(push).not.toHaveBeenCalled()
  })

  it('adds the sale price and the list price', async () => {
    const user = userEvent.setup()
    addItem.mockResolvedValue({ ok: true })
    const discounted = product()
    discounted.variants[0] = {
      ...discounted.variants[0],
      price: 20,
      discountType: DiscountType.PERCENT,
      discountValue: 25,
    }
    render(<ProductPurchasePanel product={discounted} />)

    await user.click(screen.getByRole('button', { name: 'Add to Cart' }))

    expect(addItem).toHaveBeenCalledWith(
      expect.objectContaining({ unitPrice: 15, listPrice: 20 }),
    )
  })
  it('guest at the stock limit: disables Add to Cart and explains why', async () => {
    const user = userEvent.setup()
    guestCart([cartLine(1)])
    render(<ProductPurchasePanel product={product(1)} />)

    const addButton = screen.getByRole('button', { name: 'Add to Cart' })
    expect(addButton).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Increase quantity' }),
    ).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(
      NOTICE_MESSAGES.CART_HOLDS_ALL_STOCK,
    )

    await user.click(addButton)
    expect(addItem).not.toHaveBeenCalled()
  })

  it('guest: a cart line above the current stock also disables Add to Cart', () => {
    guestCart([cartLine(5)])
    render(<ProductPurchasePanel product={product(3)} />)

    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(
      NOTICE_MESSAGES.CART_HOLDS_ALL_STOCK,
    )
  })

  it('guest at the 99 cap: shows the cart limit line', () => {
    guestCart([cartLine(99)])
    render(<ProductPurchasePanel product={product(150)} />)

    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(
      NOTICE_MESSAGES.CART_LINE_LIMIT(CART_LINE_MAX_QUANTITY),
    )
  })

  it('guest: the quantity picker stops at what is left', async () => {
    const user = userEvent.setup()
    addItem.mockResolvedValue({ ok: true })
    guestCart([cartLine(3)])
    const { rerender } = render(<ProductPurchasePanel product={product(5)} />)

    await user.click(screen.getByRole('button', { name: 'Increase quantity' }))
    expect(
      screen.getByRole('button', { name: 'Increase quantity' }),
    ).toBeDisabled()

    guestCart([cartLine(4)])
    rerender(<ProductPurchasePanel product={product(5)} />)
    await user.click(screen.getByRole('button', { name: 'Add to Cart' }))

    expect(addItem).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 1 }),
    )
  })

  it('guest: adds what is left and toasts that count', async () => {
    const user = userEvent.setup()
    addItem.mockResolvedValue({ ok: true })
    guestCart([cartLine(3)])
    render(<ProductPurchasePanel product={product(5)} />)

    await user.click(screen.getByRole('button', { name: 'Increase quantity' }))
    await user.click(screen.getByRole('button', { name: 'Add to Cart' }))

    expect(addItem).toHaveBeenCalledWith(
      expect.objectContaining({ variantId: 'v1', quantity: 2 }),
    )
    await waitFor(() => expect(push).toHaveBeenCalledWith(ROUTES.CART))
    expect(jest.mocked(toast.success)).toHaveBeenCalledWith(
      SUCCESS_MESSAGES.CART_ITEM_ADDED,
      {
        description: SUCCESS_MESSAGES.CART_ITEM_ADDED_DETAIL(
          2,
          'Colombia Huila',
        ),
      },
    )
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('guest: disables Add to Cart while the cart loads', () => {
    guestCart([], true)
    render(<ProductPurchasePanel product={product(5)} />)

    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeDisabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('signed in at the stock limit: disables Add to Cart and explains why', async () => {
    const user = userEvent.setup()
    mockCart([cartLine(2)], { isServerCart: true })
    render(<ProductPurchasePanel product={product(2)} />)

    const addButton = screen.getByRole('button', { name: 'Add to Cart' })
    expect(addButton).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Increase quantity' }),
    ).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(
      NOTICE_MESSAGES.CART_HOLDS_ALL_STOCK,
    )

    await user.click(addButton)
    expect(addItem).not.toHaveBeenCalled()
  })

  it('signed in: has no 99 line cap, the stock is the limit', () => {
    mockCart([cartLine(99)], { isServerCart: true })
    render(<ProductPurchasePanel product={product(150)} />)

    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeEnabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('signed in: the quantity picker stops at what is left', async () => {
    const user = userEvent.setup()
    mockCart([cartLine(1)], { isServerCart: true })
    render(<ProductPurchasePanel product={product(3)} />)

    await user.click(screen.getByRole('button', { name: 'Increase quantity' }))
    expect(
      screen.getByRole('button', { name: 'Increase quantity' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeEnabled()
  })

  it('signed in: disables Add to Cart while the server cart loads', () => {
    mockCart([], { isServerCart: true, isLoading: true })
    render(<ProductPurchasePanel product={product(5)} />)

    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeDisabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
