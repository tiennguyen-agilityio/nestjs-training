import { render, screen, within } from '@testing-library/react'
import type React from 'react'

import HomePage from '@/app/(shop)/page'
import { fetchProducts } from '@/services/product'
import { type Product } from '@/types/product'
import {
  DiscountType,
  ProductStatus,
  ProductUnit,
  RoastLevel,
} from '@repo/constants'

jest.mock('@/services/product', () => ({
  fetchProducts: jest.fn(),
}))

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({
    alt,
    src,
    priority: _priority,
    ...rest
  }: React.ImgHTMLAttributes<HTMLImageElement> & {
    src: string
    priority?: boolean
  }) => <img alt={alt ?? ''} src={src} {...rest} />,
}))

const mockFetchProducts = jest.mocked(fetchProducts)

describe('HomePage actions', () => {
  beforeEach(() => {
    mockFetchProducts.mockResolvedValue({
      ok: false,
      error: 'Could not load products',
    })
  })

  it('disables placeholder actions on home page', async () => {
    const page = await HomePage()
    render(page)

    expect(
      screen.queryByRole('link', { name: 'Brew Guides' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Brew Guides')).toHaveAttribute(
      'aria-disabled',
      'true',
    )

    expect(
      screen.queryByRole('link', { name: 'Our Ethical Source' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Our Ethical Source')).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('keeps valid actions as links', async () => {
    const page = await HomePage()
    render(page)

    expect(
      screen.getByRole('link', { name: 'Shop The Collection' }),
    ).toHaveAttribute('href', '/roasts')
    expect(screen.getByRole('link', { name: 'View All' })).toHaveAttribute(
      'href',
      '/roasts',
    )
  })
})

const productFixture = (
  id: string,
  name: string,
  variant: Pick<
    Product['variants'][number],
    'price' | 'discountType' | 'discountValue'
  >,
): Product => ({
  id,
  categoryId: 'whole-bean',
  name,
  description: `${name} description`,
  roastLevel: RoastLevel.MEDIUM,
  isOrganic: false,
  isFairTrade: false,
  status: ProductStatus.ACTIVE,
  tastingNotes: 'Cocoa, caramel',
  origin: 'Colombia',
  processingMethod: 'Washed',
  variants: [
    {
      sku: `${id}-SKU`,
      size: 250,
      unit: ProductUnit.G,
      name: '250g',
      stockQuantity: 42,
      ...variant,
    },
  ],
  images: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
})

const curatedProductsFixture: Product[] = [
  productFixture('product-discounted', 'Ultra Coffee Concentrate', {
    price: 53.98,
    discountType: DiscountType.FIXED,
    discountValue: 12,
  }),
  productFixture('product-full-price', 'Ethiopian Yirgacheffe', {
    price: 24,
    discountType: DiscountType.PERCENT,
    discountValue: 0,
  }),
]

const renderCuratedCard = async (name: string): Promise<HTMLElement> => {
  mockFetchProducts.mockResolvedValueOnce({
    ok: true,
    products: curatedProductsFixture,
  })
  render(await HomePage())
  const card = screen.getByRole('heading', { name }).closest('a')
  expect(card).not.toBeNull()
  return card as HTMLElement
}

describe('HomePage curated selections prices', () => {
  it('shows the sale price with the list price struck through for a discounted product', async () => {
    const card = await renderCuratedCard('Ultra Coffee Concentrate')

    expect(within(card).getByText('$41.98')).toBeInTheDocument()
    expect(within(card).getByRole('deletion')).toHaveTextContent('$53.98')
  })

  it('shows a single price for a product without a discount', async () => {
    const card = await renderCuratedCard('Ethiopian Yirgacheffe')

    expect(within(card).getByText('$24.00')).toBeInTheDocument()
    expect(within(card).queryByRole('deletion')).not.toBeInTheDocument()
  })
})
