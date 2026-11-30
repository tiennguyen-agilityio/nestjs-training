'use client'

import { Heart, ShoppingCart } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'

import { Quantity } from '@/components/Quantity'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants/routes'
import {
  API_FALLBACK_ERRORS,
  NOTICE_MESSAGES,
  SUCCESS_MESSAGES,
} from '@/constants/messages'
import { useCart, type CartActionResult } from '@/hooks/useCart'
import type { Product } from '@/types/product'
import { CART_LINE_MAX_QUANTITY, cartRoomFor } from '@/utils/cart'
import {
  getPrimaryVariantQuantity,
  isProductOutOfStock,
} from '@/utils/inventory'
import { getProductPricing } from '@/utils/product'
import { cn } from '@/utils/styles'

export interface ProductPurchasePanelProps {
  product: Product
  className?: string
}

export function ProductPurchasePanel({
  product,
  className,
}: ProductPurchasePanelProps) {
  const router = useRouter()
  const { addItem, items, isServerCart, isLoading } = useCart()
  const productName = product.name
  const stock = getPrimaryVariantQuantity(product)
  const variantId = product.variants[0]?.id ?? ''
  const isOutOfStock = isProductOutOfStock(product)
  // The cart (browser or server) limits the add; signed in, the API checks it again.
  // Only the browser cart caps a line at 99.
  const lineCap = isServerCart
    ? Number.POSITIVE_INFINITY
    : CART_LINE_MAX_QUANTITY
  const room = cartRoomFor(items, variantId, stock, lineCap)
  const isAtCartLimit = !isOutOfStock && room === 0
  const isCartLoading = isLoading
  const isBlocked = isOutOfStock || isAtCartLimit || isCartLoading
  const maxSelectable = Math.max(room, 1)
  const [selected, setQuantity] = useState(1)
  const quantity = Math.min(selected, maxSelectable)
  const [isAdding, setIsAdding] = useState(false)

  const handleAddToCart = async () => {
    if (isBlocked || isAdding) {
      return
    }

    const primaryImage = [...product.images]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .find((image) => Boolean(image.url))
    const { listPrice, salePrice: unitPrice } = getProductPricing(product)
    const meta = [product.roastLevel, product.tastingNotes]
      .filter(Boolean)
      .join(' • ')

    setIsAdding(true)
    let result: CartActionResult
    try {
      result = await addItem({
        variantId,
        productId: product.id,
        name: productName,
        meta,
        imageUrl: primaryImage?.url ?? '',
        unitPrice,
        listPrice,
        quantity,
        maxQuantity: stock,
      })
    } catch {
      result = { ok: false, error: API_FALLBACK_ERRORS.CART_ADD }
    } finally {
      setIsAdding(false)
    }

    if (!result.ok) {
      toast.error(result.error)
      return
    }

    toast.success(SUCCESS_MESSAGES.CART_ITEM_ADDED, {
      description: SUCCESS_MESSAGES.CART_ITEM_ADDED_DETAIL(
        quantity,
        productName,
      ),
    })
    router.push(ROUTES.CART)
  }

  const handleWishlist = () => {
    toast.info('Wishlist is coming soon.', {
      description: productName,
    })
  }

  return (
    <div
      className={cn('w-full space-y-4', className)}
      data-testid="product-purchase-panel"
    >
      <div className="flex w-full gap-6">
        <Quantity
          value={quantity}
          min={1}
          max={maxSelectable}
          onChange={setQuantity}
          disabled={isBlocked}
        />

        <Button
          type="button"
          className="flex-1 h-14 w-auto w-max-content rounded-2xl text-base font-bold shadow-md"
          onClick={() => void handleAddToCart()}
          disabled={isBlocked || isAdding}
        >
          <ShoppingCart className="size-4" aria-hidden />
          Add to Cart
        </Button>
      </div>

      {isAtCartLimit && (
        <p role="status" className="text-sm text-on-surface-variant">
          {stock > lineCap
            ? NOTICE_MESSAGES.CART_LINE_LIMIT(CART_LINE_MAX_QUANTITY)
            : NOTICE_MESSAGES.CART_HOLDS_ALL_STOCK}
        </p>
      )}

      <div className="flex w-full flex-col gap-3">
        <Button
          disabled
          type="button"
          variant="outline"
          className="coming-soon h-12 w-full rounded-2xl border-2 border-primary bg-transparent font-semibold text-primary hover:bg-primary/5 dark:hover:bg-primary/10"
          onClick={handleWishlist}
        >
          <Heart className="size-4" aria-hidden />
          Add to Wishlist
        </Button>
      </div>
    </div>
  )
}
