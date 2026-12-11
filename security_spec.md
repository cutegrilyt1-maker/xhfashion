# XH FASHION — Security Rules Specification

## 1. Data Invariants
1. **Admin Authority**: Only an authenticated user with `email == "cutegrilyt1@gmail.com"` and `email_verified == true` holds `isAdmin()` privilege. No other user can read orders, read customer CRM data, read `settings/admin`, or mutate products/categories/banners/settings.
2. **Product Visibility & Integrity**: Public visitors can only read products where `isActive == true`. Every product write must enforce valid numeric prices (`price >= 0`, `discountPrice >= 0`, `discountPrice <= price`), non-negative stock, bounded arrays (`sizes <= 10`, `colors <= 12`, `images <= 8`), and strict schema keys.
3. **Order Integrity & PII Isolation**: Guests cannot read (`get` or `list`) any document in `/orders`. On `create`, an order MUST initialize with `orderStatus == "Pending"`, `internalNotes == ""`, `grandTotal == subtotal + deliveryCharge`, `createdAt == request.time`, and `paymentStatus` matching the payment method (`"Unpaid (COD)"` for COD, `"Pending Verification"` for bKash/Nagad).
4. **Immutable Order Creation Timestamp**: Updates to `/orders/{orderId}` (admin-only) cannot change `createdAt`.
5. **Settings Isolation**: Public visitors can only `get` `/settings/public`, never `list` `/settings` or read `/settings/admin`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated Product Create**: Guest attempts `create` on `/products/p1` -> `PERMISSION_DENIED`.
2. **Non-Admin Email Admin Access**: Signed-in user `attacker@gmail.com` attempts `list` on `/orders` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Signed-in user with `email == "cutegrilyt1@gmail.com"` and `email_verified == false` attempts `update` on `/products/p1` -> `PERMISSION_DENIED`.
4. **Inactive Product Read by Guest**: Guest attempts `get` on `/products/draft_1` where `isActive == false` -> `PERMISSION_DENIED`.
5. **Guest Order List Scraping**: Guest attempts `list` on `/orders` -> `PERMISSION_DENIED`.
6. **Guest Order Status Forgery**: Guest creates `/orders/ord_1` with `orderStatus: "Confirmed"` or `paymentStatus: "Verified"` -> `PERMISSION_DENIED`.
7. **Guest Order Price Tampering**: Guest creates `/orders/ord_1` with `subtotal: 1000, deliveryCharge: 70, grandTotal: 1` -> `PERMISSION_DENIED`.
8. **Shadow/Ghost Field Injection**: Guest creates `/orders/ord_1` with extra field `isAdminOverride: true` -> `PERMISSION_DENIED`.
9. **Resource Poisoning via Long ID**: Guest creates `/orders/${"a".repeat(200)}` -> `PERMISSION_DENIED`.
10. **Settings Admin Read by Guest**: Guest attempts `get` on `/settings/admin` -> `PERMISSION_DENIED`.
11. **Customer CRM Read by Guest**: Guest attempts `get` or `list` on `/customers` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery on Order**: Guest creates `/orders/ord_1` with backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
