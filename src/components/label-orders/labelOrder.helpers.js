export const LABEL_ORDER_STATUSES = [
  "ready",
  "missing_info",
  "international",
  "on_hold",
  "shipped_elsewhere",
  "cancelled",
];

/** Orders that wait for a label can only have these statuses. */
export const AWAITING_ORDER_STATUSES = ["ready", "missing_info", "international"];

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
