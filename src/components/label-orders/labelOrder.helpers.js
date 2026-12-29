export const LABEL_ORDER_STATUSES = [
  "ready",
  "missing_info",
  "international",
  "on_hold",
  "shipped_elsewhere",
  "cancelled",
  "purchasing",
  "review",
  "label_ready",
  "shipped",
];

/** Orders that wait for a label can only have these statuses. */
export const AWAITING_ORDER_STATUSES = ["ready", "missing_info", "international"];

/** A label can be bought, and until then the package can be changed. */
export const canBuyLabel = (order) => ["ready", "missing_info"].includes(order.status);

export const canCancelOrder = (order) =>
  [...AWAITING_ORDER_STATUSES, "on_hold"].includes(order.status);

/** Only what was cancelled here; the store decides about the rest. */
export const canRestoreOrder = (order) =>
  order.status === "cancelled" && Boolean(order.cancelled_at);

export const canPrintLabel = (order) =>
  ["label_ready", "shipped"].includes(order.shipment?.status) && Boolean(order.shipment.label_url);

export const formatDimensions = (order) =>
  order.length_in ? `${order.length_in} × ${order.width_in} × ${order.height_in} in` : null;

export const orderAddressLines = (order) =>
  [
    order.ship_to_company,
    order.ship_to_street1,
    order.ship_to_street2,
    [order.ship_to_city, [order.ship_to_state, order.ship_to_postal_code].filter(Boolean).join(" ")]
      .filter(Boolean)
      .join(", "),
    order.ship_to_country === "US" ? null : order.ship_to_country,
  ].filter(Boolean);
