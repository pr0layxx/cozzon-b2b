# Admin API guide
Login with email, password and TOTP. Pass access token in the bearer header. Use /api/v1/admin for catalogue, inventory, order creation/cancellation/shipments, customers, business verification, booking and CRM lists, quotations, content, settings, audit, job retry, dashboard and system monitoring. Paginated lists default to 20, max 100. See API reference for route permission matrix and schemas in source. Never render private file paths or internal notes to the customer application.


## Admin panel endpoints in 0.3.0

After sign-in the panel requests `GET /api/v1/admin/me` to determine the available workspaces. Selectors use `GET /api/v1/admin/lookups/:kind` with a search term or selected UUID, page and limit. Each kind checks the corresponding business permissions. Staff assignment selectors omit password and authenticator fields.

Order entry uses customer order-addresses, then `POST /api/v1/admin/orders/price` with customer, item quantities, customisations, method and address IDs. The order creation call includes the returned total and a unique idempotency key. A price change requires a fresh review. Admin-created quotations and staff-managed bookings use the same business rules as their underlying workflows.