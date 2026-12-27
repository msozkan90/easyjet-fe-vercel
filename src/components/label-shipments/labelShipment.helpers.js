/**
 * Version of the weight-difference text shown on the purchase screen. It must match
 * LABEL_TERMS_VERSION on the API: change both together with the text itself.
 */
export const LABEL_TERMS_VERSION = "2026-12-23";

export const LABEL_SHIPMENT_STATUSES = [
  "draft",
  "purchasing",
  "label_ready",
  "shipped",
  "void_pending",
  "voided",
  "review",
];

// USPS state, territory and military codes; the API accepts US addresses only.
export const US_STATE_OPTIONS =
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI AA AE AP"
    .split(" ")
    .map((code) => ({ value: code, label: code }));

/** "Shipped" can be taken back until the store may have told the buyer. */
export const canUndoShipped = (shipment) =>
  shipment.status === "shipped" && shipment.store_update?.can_undo !== false;

/** Once it cannot be taken back, an unused label can still be voided directly. */
export const canVoid = (shipment) =>
  shipment.status === "label_ready" ||
  (shipment.status === "shipped" &&
    !canUndoShipped(shipment) &&
    shipment.store_update.status !== "pending");

export const responseData = (response) => response?.data ?? response ?? null;

export const apiError = (error) => {
  const body = error?.response?.data?.error;
  return {
    code: body?.details?.reason || body?.code || null,
    message: body?.message || null,
    /** No response at all: the request may still have been carried out. */
    unanswered: !error?.response,
  };
};

export const formatWeight = (weightOz) => {
  const total = Number(weightOz);
  if (!Number.isFinite(total)) return "-";
  const pounds = Math.floor(total / 16);
  const ounces = Math.round((total - pounds * 16) * 100) / 100;
  return [pounds ? `${pounds} lb` : null, ounces || !pounds ? `${ounces} oz` : null]
    .filter(Boolean)
    .join(" ");
};

export const toFormValues = (shipment) => {
  const total = Number(shipment.weight_oz || 0);
  const pounds = Math.floor(total / 16);
  return {
    reference: shipment.reference,
    ship_to_name: shipment.ship_to_name,
    ship_to_street1: shipment.ship_to_street1,
    ship_to_street2: shipment.ship_to_street2,
    ship_to_city: shipment.ship_to_city,
    ship_to_state: shipment.ship_to_state,
    ship_to_postal_code: shipment.ship_to_postal_code,
    ship_to_phone: shipment.ship_to_phone,
    ship_to_email: shipment.ship_to_email,
    weight_lb: pounds || undefined,
    weight_oz: Math.round((total - pounds * 16) * 100) / 100 || undefined,
    length_in: shipment.length_in,
    width_in: shipment.width_in,
    height_in: shipment.height_in,
  };
};

const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || "");
const isUsZip = (value) => /^\d{5}(-?\d{4})?$/.test(value || "");

/** What the store sent; anything it left out or got wrong stays empty for the customer to fill in. */
export const orderToFormValues = (order) => {
  const state = order.ship_to_state?.toUpperCase();
  return Object.fromEntries(
    Object.entries({
      ...toFormValues(order),
      reference: order.order_number.slice(0, 100),
      ship_to_state: US_STATE_OPTIONS.some((option) => option.value === state) ? state : null,
      ship_to_postal_code: isUsZip(order.ship_to_postal_code) ? order.ship_to_postal_code : null,
      ship_to_email: isEmail(order.ship_to_email) ? order.ship_to_email : null,
    }).map(([key, value]) => [key, value ?? undefined]),
  );
};

export const totalOunces = ({ weight_lb, weight_oz }) =>
  Math.round((Number(weight_lb || 0) * 16 + Number(weight_oz || 0)) * 100) / 100;

export const isValidWeight = (values) => {
  const total = totalOunces(values);
  return total > 0 && total <= 2400;
};

/** Everything a label needs; the API checks the details. */
export const isCompleteShipment = (values) =>
  isValidWeight(values) &&
  [
    "ship_to_name",
    "ship_to_street1",
    "ship_to_city",
    "ship_to_state",
    "ship_to_postal_code",
    "length_in",
    "width_in",
    "height_in",
  ].every((field) => values[field]);

export const toPayload = ({ weight_lb, weight_oz, ...values }) => ({
  ...values,
  weight_oz: totalOunces({ weight_lb, weight_oz }),
});

export const addressLines = (shipment) =>
  [
    shipment.ship_to_street1,
    shipment.ship_to_street2,
    `${shipment.ship_to_city}, ${shipment.ship_to_state} ${shipment.ship_to_postal_code}`,
  ].filter(Boolean);

const PROVIDER_NAMES = { nestshipper: "NestShipper", parkbey: "Parkbey" };

export const providerName = (provider) => PROVIDER_NAMES[provider] || provider || "-";
