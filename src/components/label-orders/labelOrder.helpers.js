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

/** Where a label is bought for the order: its draft when there is one, else a filled form. */
export const buyLabelPath = (order) => {
  if (!["ready", "missing_info"].includes(order.status)) return null;
  const query = order.shipment ? `id=${order.shipment.id}` : `order=${order.id}`;
  return `/dashboard/label-shipments/new?${query}`;
};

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
