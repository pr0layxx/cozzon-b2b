# CozzoN buyer storefront

## Run locally in VS Code

1. Open the Desktop/BACKEND folder in VS Code. Start the configured MySQL service.
2. Open Terminal → New Terminal. Run `pwsh -NoProfile -File .\Start-CozzoN.ps1` from the BACKEND folder. The launcher checks MySQL through the API and starts the worker and both websites. Keep that terminal open.
3. Open [the shop](http://127.0.0.1:5175) in one tab and [the admin panel](http://127.0.0.1:5174) in another. Use a buyer account for shopping. Staff sign in on the admin panel with their authenticator code.
4. Press Ctrl+C in the launcher terminal to stop the workspace before restarting it. If port 3000 is busy, check [API readiness](http://127.0.0.1:3000/health/ready) and check for an existing launcher.

## First catalogue setup

- Publish product photos in Media Library. In the catalogue, add a product with variants, stock or made-to-order availability, a minimum order quantity (MOQ) and volume pricing. For sizes that share the same discount, choose PRODUCT for MOQ aggregation. Set the minimum per colour and mixed-colour extra in rupees per piece. For example, a ₹10 extra on 50 pieces split across two colours adds ₹500. Mixing sizes within one colour adds ₹0.
- Under Website content, choose Add client. Add the organisation name, public logo and full website address. For buyer reviews choose Add buyer review and attach a published screenshot or enter the review text. Set the status to PUBLISHED and refresh the shop. Storefront & policies controls the two sections.
- Under Business settings, set the contact phone to enable direct calling. Use the buyer homepage settings to replace the custom order planning photo.
- Under Products, set the one-piece sample price in rupees and save. Zero disables it. A published product needs an available variant or made-to-order status. Each sample order contains one blank piece. The server checks availability, tax and delivery at checkout.
- Buy now checks out the current selection without changing the bag. Sign in, add or select an address, review the total, then place the order. Samples and bulk orders use separate pricing.

## Buy now and phone orders

Set the Order phone number under Business settings → Buyer homepage. Include the country code. After saving, refresh the shop to check the dial link.
Buyers select a size and Use MOQ, or split quantities until they meet the minimum. Buy now opens address selection and checkout. Publish an active product with variants and price slabs to enable checkout. Sample cards in an empty catalogue are for browsing.


1. In Orders, choose Create order. Select PHONE, link the buyer account, select the delivery address and items, then confirm the total and save.
2. Record the payment actually received in Payments. For an order worth ₹20,000 with ₹5,000 received, the buyer sees ₹15,000 remaining in order history.
3. Record the remaining amount after collection. The buyer can reopen the order to see Paid in full. Staff handle changes and settlement for phone orders.

## Working on the code

- src/main.tsx contains navigation, homepage, product configuration, saved items and the shopping bag.
- src/data.ts connects to /api/v1 and defines the preview catalogue. src/pricing.js calculates estimates and balances. The API calculates the checkout price.
- src/style.css defines typography, colours and responsive layouts. public/images contains the local branding and sample photography.
- From the frontend folder run `npm.cmd test` and `npm.cmd run build` after changes. The launcher serves the built site. Restart after rebuilding. For live editing, stop the launcher and run the backend and worker separately alongside `npm.cmd run dev` in the frontend.
- Local payment simulation records a test transaction. Live Razorpay payments and email delivery require the corresponding backend provider configuration.
