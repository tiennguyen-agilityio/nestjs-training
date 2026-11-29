import { UserRole, VALIDATION_RULES } from '@repo/constants'

export const ERROR_MESSAGES = {
  ORDER_NOT_FOUND: 'Order not found.',
  PRODUCT_VARIANT_NOT_FOUND: 'Product variant not found.',
  ORDER_NOT_CANCELLABLE:
    'This order can no longer be cancelled. Contact the shop for help.',
  IDENTIFIER_REQUIRED: 'Enter your email address',
  IDENTIFIER_EMAIL_INVALID: 'Enter a valid email address',
  PASSWORD_REQUIRED: 'Enter your password',
  EMAIL_ADDRESS_REQUIRED: 'Enter your email address',
  EMAIL_ADDRESS_INVALID: 'Enter a valid email address',
  PASSWORD_MIN_LENGTH: 'Password must be at least 8 characters',
  FIRST_NAME_REQUIRED: 'Enter your first name',
  LAST_NAME_REQUIRED: 'Enter your last name',
  RECIPIENT_NAME_TOO_LONG: `First name and last name must be at most ${VALIDATION_RULES.NAME.MAX_LENGTH} characters together`,
  SOMETHING_WENT_WRONG: 'Something went wrong',
  SIGN_OUT_FAILED: 'Logout failed. Something went wrong.',
  UNEXPECTED_PROFILE_RESPONSE: 'Unexpected profile response',
  NETWORK_ERROR: 'Network error',
  FIELD_REQUIRED: 'This field is required',
  REFUND_AMOUNT_MIN: 'Enter an amount above 0.',
  REFUND_AMOUNT_MAX: (max: string) => `At most ${max} can be refunded.`,
  REFUND_AMOUNT_DECIMALS: 'Use at most 2 decimals.',
  REFUND_REASON_REQUIRED: 'Enter a reason when refunding less than was paid.',
  REFUND_REASON_MAX: `Use at most ${VALIDATION_RULES.ORDER.REFUND_REASON_MAX_LENGTH} characters.`,
  SHIPPING_METHOD_ID_MISSING: 'Missing shipping method id.',
  IMAGE_UPLOAD_NOT_CONFIGURED: 'Image upload is not configured',
  PRODUCT_AVATAR_REQUIRED: 'Main hero image is required',
  PRODUCT_GALLERY_REQUIRED: 'At least one gallery image is required',
  ADDRESS_REQUIRED: 'Enter your delivery address',
  PHONE_NUMBER_REQUIRED: 'Enter your phone number',
  CITY_REQUIRED: 'Enter your city',
  DISTRICT_REQUIRED: 'Enter your district',
  WARD_REQUIRED: 'Enter your ward',
  POSTAL_CODE_REQUIRED: 'Enter your postal code',
  CARD_NUMBER_REQUIRED: 'Enter your card number',
  CARD_NUMBER_INVALID: 'Enter a valid card number',
  EXPIRY_DATE_REQUIRED: 'Enter your expiry date',
  EXPIRY_DATE_INVALID: 'Enter expiry date as MM/YY',
  CVC_REQUIRED: 'Enter your CVC',
  CVC_INVALID: 'Enter a valid CVC',
  PROFILE_SYNC_DELAYED:
    'Saved, but syncing your profile is taking longer than expected. Refresh in a moment to confirm.',
  CART_MERGE_ADJUSTED: 'Some items changed when your cart was merged: ',
  CART_MERGE_LOWERED: (name: string, quantity: number) =>
    `${name} (only ${quantity} left)`,
  CART_MERGE_SKIPPED: (name: string) => `${name} (out of stock)`,
  CART_LINE_EXCEEDS_STOCK: (left: number, have: number) =>
    `Only ${left} left · you have ${have}`,
  ORDER_LINE_ERROR:
    'This item cannot be ordered. Update your cart and try again.',
  ORDER_OUT_OF_STOCK: (names: string) =>
    `${names} is out of stock in the quantity you chose. Update your cart and try again.`,
  ORDER_ITEM_UNAVAILABLE: (names: string) =>
    `${names} can no longer be bought. Remove it from your cart and try again.`,
  ORDER_ITEMS_CHANGED:
    'Some items in your cart changed. Review your cart and try again.',
  ORDER_CART_EMPTY: 'Your cart is empty. Add an item before checking out.',
  ORDER_SHIPPING_METHOD_UNAVAILABLE:
    'This shipping method is no longer available. Choose another one.',
  PAYMENT_ORDER_EXPIRED: 'The time to pay for this order has passed.',
  PAYMENT_NOT_PAYABLE: 'This order cannot be paid now.',
  PAYMENT_GATEWAY_UNAVAILABLE:
    'The payment provider cannot be reached. Try again in a moment.',
  PAYMENT_GATEWAY_REJECTED: 'The payment provider refused this payment.',
  PAYMENT_METHOD_UNAVAILABLE:
    'Online payment is not available for this method yet.',
} as const

// Form validation copy shown by the web forms, in place of the packages'
// API-style VALIDATION_MESSAGES / DISCOUNT_*_MESSAGE (DTO field names): the
// label is the one the user sees. The rules themselves come from the packages.
export const FORM_MESSAGES = {
  minLength: (label: string, minimum: number) =>
    `${label} must be at least ${minimum} characters`,
  maxLength: (label: string, maximum: number) =>
    `${label} must be at most ${maximum} characters`,
  min: (label: string, minimum: number | string) =>
    `${label} must be at least ${minimum}`,
  max: (label: string, maximum: number | string) =>
    `${label} must be at most ${maximum}`,
  isInt: (label: string) => `${label} must be a whole number`,
  maxDecimals: (label: string, places: number) =>
    `${label} must have at most ${places} decimal places`,
  DISCOUNT_PERCENT: `Discount must be less than ${VALIDATION_RULES.DISCOUNT.PERCENT_MAX}%`,
  DISCOUNT_FIXED: 'Discount must be less than the base price',
} as const

export const API_FALLBACK_ERRORS = {
  CATEGORY_CREATE: 'Could not create category',
  CATEGORY_DELETE: 'Could not delete category',
  CATEGORY_LOAD: 'Could not load category',
  CATEGORY_UPDATE: 'Could not update category',
  CATEGORY_RESTORE: 'Could not restore category. Please try later',
  CATEGORIES_LOAD: 'Could not load categories',
  PRODUCT_CREATE: 'Could not create product',
  PRODUCT_DELETE: 'Could not delete product',
  PRODUCT_LOAD: 'Could not load product',
  PRODUCT_UPDATE: 'Could not update product',
  PRODUCTS_LOAD: 'Could not load products',
  IMAGE_UPLOAD: 'Could not upload image',
  USERS_LOAD: 'Could not load users',
  USER_DELETE: 'Could not delete user',
  USER_UPDATE: 'Could not update user',
  PROFILE_LOAD: 'Could not load profile',
  ORDER_CREATE: 'Could not place order',
  ORDER_CANCEL: 'Could not cancel order',
  ORDER_DELETE: 'Could not delete order',
  ORDER_STATUS_UPDATE: 'Could not update order status',
  ORDER_SHIPPING_STATUS_UPDATE: 'Could not update shipping status',
  REFUND_CREATE: 'Could not refund the payment',
  REFUND_RETRY: 'Could not retry the refund',
  ORDERS_LOAD: 'Could not load orders',
  ORDER_LOAD: 'Could not load order',
  PAYMENT_START: 'Could not start the payment. Try again.',
  PAYMENT_CAPTURE: 'Could not complete the PayPal payment',
  SHIPPING_METHODS_LOAD: 'Could not load shipping methods',
  SHIPPING_METHOD_LOAD: 'Could not load shipping method',
  SHIPPING_METHOD_CREATE: 'Could not create shipping method',
  SHIPPING_METHOD_UPDATE: 'Could not update shipping method',
  SHIPPING_METHOD_DELETE: 'Could not delete shipping method',
  CART_LOAD: 'Could not load your cart',
  CART_ADD: 'Could not add to cart',
  CART_UPDATE: 'Could not update the cart',
  CART_REMOVE: 'Could not remove the item',
  CART_MERGE: 'Could not merge your cart',
  INVENTORY_LOAD: 'Could not load inventory',
  DASHBOARD_SUMMARY_LOAD: 'Could not load the dashboard summary',
  INVENTORY_ITEM_LOAD: 'Could not load the variant stock',
  STOCK_RESTOCK: 'Could not restock',
  STOCK_ADJUST: 'Could not adjust the stock',
  STOCK_HISTORY_LOAD: 'Could not load the stock history',
} as const

export const SUCCESS_MESSAGES = {
  CART_ITEM_ADDED: 'Added to cart',
  CART_ITEM_ADDED_DETAIL: (quantity: number, name: string) =>
    `${quantity} × ${name}`,
  ORDER_PLACED: 'Order placed successfully',
  ORDER_CANCELLED: 'Order cancelled',
  STOCK_RESTOCKED: 'Stock restocked',
  STOCK_ADJUSTED: 'Stock adjusted',
  ORDER_TOTAL: (total: string) => `Order total: ${total}`,
  SIGNED_OUT: 'Signed out successfully',
  CATEGORY_CREATED: 'Category created',
  CATEGORY_UPDATED: 'Category updated',
  CATEGORY_DELETED: 'Category removed',
  CATEGORY_RESTORED: 'Category restored',
  PRODUCT_CREATED: 'Product created',
  PRODUCT_UPDATED: 'Product updated',
  PRODUCT_DELETED: 'Product removed',
  ORDER_DELETED: 'Order removed',
  ORDER_STATUS_UPDATED: 'Order status updated',
  ORDER_SHIPPING_STATUS_UPDATED: 'Shipping status updated',
  REFUND_STARTED: 'Refund sent to the payment provider',
  REFUND_RETRIED: 'Refund sent again',
  USER_ROLE_UPDATED: 'User role updated',
  USER_DELETED: 'User removed',
  PROFILE_UPDATED: 'Profile updated',
  DRAFT_DISCARDED: 'Draft discarded',
  SHIPPING_METHOD_CREATED: 'Shipping method created',
  SHIPPING_METHOD_UPDATED: 'Shipping method updated',
  SHIPPING_METHOD_DELETED: 'Shipping method removed',
  SHIPPING_METHOD_ACTIVATED: 'Shipping method activated',
  SHIPPING_METHOD_DEACTIVATED: 'Shipping method deactivated',
  CART_MERGED: (count: number) =>
    `Your device cart was merged into your account cart (${count} item${count === 1 ? '' : 's'})`,
}

// Notices shown in place of a page's content.
export const NOTICE_MESSAGES = {
  PRODUCT_DELETED: {
    MESSAGE: 'This product has been deleted, so it can no longer be edited.',
    ACTION: 'Back to products',
  },
  SHIPPING_METHODS_EMPTY: {
    MESSAGE: 'No delivery options available right now.',
  },
  SHIPPING_METHOD_DELETED_LOCKED: 'Deleted shipping methods cannot be modified',
  ORDER_PAYMENT: {
    PAID: 'Payment received.',
    CONFIRMING: 'Confirming your payment…',
    STILL_CONFIRMING:
      'We are still confirming your payment. Refresh this page in a moment.',
    NOT_COMPLETED: 'Payment not completed.',
    FAILED: 'Payment failed. Try another card.',
    COD: 'Pay when your order arrives.',
    PAY_BY_HINT: (minutes: number) =>
      `${minutes} min left to pay. After that the order is cancelled and its items go back on sale.`,
    WINDOW_CLOSED: 'Payment window closed.',
    RETRY_COMING_SOON:
      'Coming soon: retrying with this method is not available yet.',
  },
  /** The order-success page's sub-line under its heading. */
  ORDER_SUCCESS: {
    THANK_YOU:
      'Thank you for choosing CoffeeHub. Your sensory journey begins now.',
    CONFIRMING: "We're confirming your payment. This page updates on its own.",
    ACTION_NEEDED: 'Complete your payment to start roasting your order.',
    CLOSED: 'This order is no longer open for payment.',
  },
  /** A movement's change: `+10 stock`, `−2 reserved`. */
  STOCK_MOVEMENT: {
    STOCK: (signed: string) => `${signed} stock`,
    RESERVED: (signed: string) => `${signed} reserved`,
    SYSTEM: 'System',
  },
  /** Under Add to Cart when the guest cart already holds what can be bought. */
  CART_HOLDS_ALL_STOCK: 'Your cart already holds all the stock that is left.',
  CART_LINE_LIMIT: (max: number) =>
    `Your cart already holds the most you can add (${max}).`,
  LOW_STOCK: (count: number) =>
    count === 0
      ? 'Stock levels are fine.'
      : `${count} ${count === 1 ? 'item is' : 'items are'} running low on stock.`,
}

export const DIALOG_MESSAGES = {
  CATEGORY: {
    DELETE: {
      ACTION: 'Remove',
      DESCRIPTION: (name: string) => `This will remove ${name}.`,
    },
  },
  PRODUCT: {
    DELETE: {
      ACTION: 'Delete Product',
      DESCRIPTION:
        'Are you sure you want to delete this product? This action cannot be undone.',
    },
    DISCARD_CHANGES: {
      TITLE: 'Discard your changes?',
      DESCRIPTION: 'Everything you changed on this form will be lost.',
      KEEP: 'Keep editing',
    },
    LEAVE_UNSAVED: {
      TITLE: 'Leave without saving?',
      DESCRIPTION: 'Your changes on this form have not been saved.',
      ACTION: 'Leave page',
      KEEP: 'Keep editing',
    },
  },
  ORDER: {
    CANCEL: {
      TITLE: 'Cancel this order?',
      ACTION: 'Cancel order',
      KEEP: 'Keep order',
      DESCRIPTION: (orderNumber: string) =>
        `Order ${orderNumber} will be cancelled and its items go back into stock. This cannot be undone.`,
      WILL_BE_REFUNDED: 'The payment will be refunded.',
      ADMIN_REFUND_NEXT:
        'The order will be cancelled and its items go back into stock. Refund it in the next step.',
      CAN_CANCEL:
        'You can cancel until the order ships. Its items go back into stock.',
      SHIPPED: 'Cannot be cancelled: the order has already shipped.',
      PAYMENT_REVIEW:
        'Your payment is under review, the order cannot be cancelled yet.',
    },
    REFUND: {
      TITLE: 'Refund this order?',
      ACTION: 'Send refund',
      KEEP: 'Keep payment',
      DESCRIPTION: (orderNumber: string) =>
        `The amount goes back to the customer of order ${orderNumber} through the payment provider.`,
      REASON_HINT: 'Required when refunding less than was paid.',
    },
    RETURN: {
      TITLE: 'Mark this order as returned?',
      ACTION: 'Mark as returned',
      KEEP: 'Keep shipping',
      DESCRIPTION: (orderNumber: string) =>
        `Order ${orderNumber} will be cancelled and its items go back into stock. This cannot be undone.`,
      REFUND_NEXT: 'Refund it in the next step.',
    },
    DELETE: {
      ACTION: 'Delete order',
      DESCRIPTION: (orderLabel: string) =>
        `Are you sure you want to delete order ${orderLabel}? This action cannot be undone.`,
    },
  },
  SHIPPING_METHOD: {
    DELETE: {
      TITLE: 'Remove this shipping method?',
      ACTION: 'Delete',
    },
  },
  USER: {
    FALLBACK_LABEL: 'this user',
    DELETE: {
      ACTION: 'Delete user',
      DESCRIPTION: (userLabel: string) =>
        `Are you sure you want to delete ${userLabel}? This action cannot be undone.`,
    },
    ROLE_CHANGE: {
      TITLE: 'Change role?',
      ACTION: 'Change role',
      DESCRIPTION: {
        [UserRole.ADMIN]: (userLabel: string) =>
          `Make ${userLabel} an Admin? They get full dashboard access.`,
        [UserRole.USER]: (userLabel: string) =>
          `Make ${userLabel} a User? They lose dashboard access.`,
      } satisfies Record<UserRole, (userLabel: string) => string>,
    },
  },
}
