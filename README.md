# XH FASHION — E-Commerce Storefront & Admin Dashboard

A production-oriented, mobile-first fashion e-commerce platform built with **React, TypeScript, Tailwind CSS, React Router, Firebase Authentication, and Cloud Firestore**.

## Features
- **Storefront**: Responsive navigation, expandable global search, 14 curated categories, featured/new/trending/seasonal collections, product cards with Bangladeshi Taka (`৳`) pricing.
- **Product Detail Pages**: Multi-image gallery with zoom modal, fabric & GSM specs, color selection, per-product configurable sizes with stock lock, Inches/CM size guide, Quick Add, and Buy Now.
- **Shopping Cart**: `localStorage`-persisted cart drawer with live quantity steppers, inline size/color switching, and stock checks.
- **Guest Checkout & WhatsApp Integration**: 64-district selector, automatic Dhaka (`৳70`) / Outside Dhaka (`৳120`) calculation, COD / bKash Manual / Nagad Manual payment flows, Firestore order persistence BEFORE opening WhatsApp (`https://wa.me/8801302546021`), and an order confirmation receipt page.
- **Private Admin Control Panel (`/admin`)**: Protected by a server-verified numeric PIN (`/admin/login`), with 13 management sections covering Analytics, Products, Categories, Orders, Customers, Inventory, Banners, Payments, Delivery, Website Content, Store Settings, and Admin Security.

## Firebase Project Setup (`xh-fashion-fba51`)
1. The app is connected to Firebase project `xh-fashion-fba51` (Firestore `(default)`, Auth, and Analytics).
2. In your Firebase Console for `xh-fashion-fba51`:
   - Enable **Cloud Firestore** (**Build → Firestore Database → Create database**).
   - Ensure Firestore Rules allow storefront reads, guest order creation, and admin catalog/order updates.
3. Visit `/admin/login` and enter your private admin PIN to unlock the dashboard.
4. Inside `/admin`, click **Publish Starter Catalog** to populate Firestore with the initial 10 products, 14 categories, banners, and store settings.

## Free-Tier Notes
- Uses Cloud Firestore and Firebase Authentication (no Blaze-only Storage bucket required; product/banner images support external HTTPS URLs and the built-in studio gallery).
- Payment screenshots on manual bKash/Nagad checkout accept optional external image URLs alongside the required Transaction ID.

## Build & Deployment
```bash
npm install
npm run lint
npm run build
```
Deploy the `dist/` output to Firebase Hosting, Vercel, or Cloud Run.
