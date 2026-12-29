"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Alert,
  Button,
  Checkbox,
  Divider,
  Empty,
  Form,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Skeleton,
  Spin,
  Tag,
  Typography,
} from "antd";
import { EditOutlined, ReloadOutlined } from "@ant-design/icons";
import {
  addressLines,
  apiError,
  isCompleteShipment,
  LABEL_TERMS_VERSION,
  orderToFormValues,
  responseData,
  toFormValues,
  toPayload,
} from "@/components/label-shipments/labelShipment.helpers";
import PurchaseResult from "@/components/label-shipments/PurchaseResult";
import RecipientFields from "@/components/label-shipments/RecipientFields";
import { ErrorState } from "@/components/ui/StateView";
import { useTranslations } from "@/i18n/use-translations";
import { LabelOrdersAPI, LabelShipmentsAPI } from "@/utils/api";
import { formatMoney } from "@/utils/formatMoney";
import { isEntityAdmin } from "@/utils/rbac";
import { refreshWalletBalance } from "@/utils/walletBalance";

const PACKAGE_INPUTS = [
  ["weight_lb", "weightLb"],
  ["weight_oz", "weightOz"],
  ["length_in", "lengthIn"],
  ["width_in", "widthIn"],
  ["height_in", "heightIn"],
];
const PACKAGE_FIELDS = ["weight_oz", "length_in", "width_in", "height_in"];
/** The order cannot get a label from here any more, so its prices are useless. */
const ORDER_CLOSED_CODES = ["LABEL_ORDER_CLOSED", "LABEL_ORDER_INTERNATIONAL", "LABEL_ORDER_HAS_LABEL"];
/** The price stays valid; the same button tries again. */
const STORE_CODES = ["LABEL_STORE_UNREACHABLE", "LABEL_STORE_DISCONNECTED"];

function OrderItems({ order }) {
  const t = useTranslations("dashboard.orders.shippingModal");
  return (
    <div className="rounded-xl border border-line bg-surface p-4 md:p-6">
      <div className="flex flex-wrap items-start gap-2">
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {t("items.title")}
          </Typography.Title>
          <Typography.Text type="secondary">{t("items.subtitle")}</Typography.Text>
        </div>
        <Tag className="rounded-full" color="geekblue">
          {t("items.orderNumber")}: {order.order_number}
        </Tag>
      </div>
      <div className="mt-4 space-y-3 md:max-h-[285px] md:overflow-y-auto md:pr-1">
        {(order.items || []).map((item, index) => (
          <div
            key={index}
            className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-subtle p-4"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface">
              {item.image_url ? (
                <img
                  src={item.image_url}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-center text-[10px] text-ink-400">{t("items.noImage")}</span>
              )}
            </div>
            <div className="min-w-0 flex-[1_1_180px] text-sm">
              <div className="font-semibold text-text wrap-anywhere">
                {item.name || item.sku || "-"}
              </div>
              <div className="text-xs text-text-secondary">SKU: {item.sku || "-"}</div>
            </div>
            <div className="text-sm font-semibold text-text">
              {t("items.quantity")}: {item.quantity}
            </div>
            {item.options?.length ? (
              <div className="min-w-0 flex-[1_1_120px] text-sm">
                {item.options.map((option, optionIndex) => (
                  <div key={optionIndex} className="wrap-anywhere">
                    {[option.name, option.value].filter(Boolean).join(": ")}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function AddressModal({ open, values, onSave, onCancel }) {
  const t = useTranslations("dashboard.orders.shippingModal");
  const tActions = useTranslations("common.actions");
  const [form] = Form.useForm();
  return (
    <Modal
      open={open}
      title={t("address.title")}
      okText={tActions("save")}
      cancelText={tActions("cancel")}
      onOk={() => form.submit()}
      onCancel={onCancel}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={values}
        preserve={false}
        onFinish={onSave}
      >
        <RecipientFields form={form} />
      </Form>
    </Modal>
  );
}

/**
 * Buys the label of a store order, laid out like ShippingRatesModal. `onClose(changed)` tells
 * whether the order may look different now.
 */
export default function LabelRatesModal({ orderId, onClose }) {
  const t = useTranslations("dashboard.orders.shippingModal");
  const tLabel = useTranslations("dashboard.labelShipments");
  const tOrders = useTranslations("dashboard.labelOrders");
  const tActions = useTranslations("common.actions");
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const [order, setOrder] = useState(null);
  const [shipment, setShipment] = useState(null);
  const [values, setValues] = useState({});
  const [loadFailed, setLoadFailed] = useState(false);
  const [rates, setRates] = useState([]);
  const [rateId, setRateId] = useState(null);
  /** False once something the prices depend on was changed. */
  const [fresh, setFresh] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [buying, setBuying] = useState(false);
  const [editingAddress, setEditingAddress] = useState(false);
  const [notice, setNotice] = useState(null);
  const changed = useRef(false);
  // Answers for an order that was closed or for older values are ignored.
  const revision = useRef(0);
  const lastQuote = useRef(0);

  const clearRates = useCallback(() => {
    revision.current += 1;
    setRates([]);
    setRateId(null);
    setFresh(false);
  }, []);

  /** Shows the order as the server has it now and returns what that is. */
  const load = useCallback(async (id) => {
    const asked = ++revision.current;
    const nextOrder = responseData(await LabelOrdersAPI.get(id));
    const nextShipment = nextOrder.shipment
      ? responseData(await LabelShipmentsAPI.get(nextOrder.shipment.id))
      : null;
    if (asked !== revision.current) return null;
    const nextValues = nextShipment ? toFormValues(nextShipment) : orderToFormValues(nextOrder);
    setOrder(nextOrder);
    setShipment(nextShipment);
    setValues(nextValues);
    return { order: nextOrder, shipment: nextShipment, values: nextValues };
  }, []);

  /** Saves what is on the screen and gets prices for exactly that. */
  const quote = useCallback(
    async (current) => {
      const asked = ++revision.current;
      const isCurrent = () => asked === revision.current;
      const run = ++lastQuote.current;
      setNotice(null);
      setQuoting(true);
      try {
        const payload = toPayload(current.values);
        changed.current = true;
        if (PACKAGE_FIELDS.some((field) => current.order[field] !== payload[field])) {
          const saved = responseData(
            await LabelOrdersAPI.setPackage(
              current.order.id,
              Object.fromEntries(PACKAGE_FIELDS.map((field) => [field, payload[field]])),
            ),
          );
          if (isCurrent()) setOrder(saved);
        }
        const draft = responseData(
          current.shipment
            ? await LabelShipmentsAPI.update(current.shipment.id, payload)
            : await LabelShipmentsAPI.create({
                ...payload,
                label_order_id: current.order.id,
                order_address_version: current.order.address_version,
              }),
        );
        if (isCurrent()) setShipment(draft);
        const result = responseData(await LabelShipmentsAPI.rates(draft.id));
        if (!isCurrent()) return;
        setRates(result.rates);
        setRateId((previous) => {
          const before = current.rates?.find((rate) => rate.rate_id === previous);
          const same = result.rates.find(
            (rate) =>
              before && rate.carrier === before.carrier && rate.service_name === before.service_name,
          );
          return (same || result.rates[0])?.rate_id ?? null;
        });
        setFresh(true);
      } catch (error) {
        if (!isCurrent()) return;
        const { code, message: text } = apiError(error);
        clearRates();
        if (code === "LABEL_ORDER_ADDRESS_CHANGED") {
          // The server already put the store's new address on the draft.
          await load(current.order.id).catch(() => {});
          setNotice(tLabel(`errors.${code}`));
        } else if (code === "LABEL_MARKUP_MISSING") setNotice(tLabel("errors.markupMissing"));
        else if (ORDER_CLOSED_CODES.includes(code)) setNotice(tLabel(`errors.${code}`));
        else setNotice(text || tLabel("errors.rates"));
      } finally {
        // An order opened meanwhile has its own request running.
        if (run === lastQuote.current) setQuoting(false);
      }
    },
    [clearRates, load, tLabel],
  );

  const open = useCallback(
    async (id) => {
      setLoadFailed(false);
      try {
        const loaded = await load(id);
        if (!loaded || (loaded.shipment && loaded.shipment.status !== "draft")) return;
        if (isCompleteShipment(loaded.values)) await quote(loaded);
      } catch {
        setLoadFailed(true);
      }
    },
    [load, quote],
  );

  useEffect(() => {
    if (!orderId) return;
    changed.current = false;
    clearRates();
    setOrder(null);
    setShipment(null);
    setValues({});
    setAccepted(false);
    lastQuote.current += 1;
    setQuoting(false);
    setEditingAddress(false);
    setNotice(null);
    open(orderId);
  }, [clearRates, open, orderId]);

  const close = () => {
    revision.current += 1;
    onClose(changed.current);
  };

  const refresh = () => {
    if (isCompleteShipment(values)) quote({ order, shipment, values, rates });
    else setNotice(tLabel("new.incomplete"));
  };

  /** Only while no prices are being fetched: those would be saved and priced for older values. */
  const change = (next) => {
    revision.current += 1;
    setFresh(false);
    // The customer confirms the values the label is bought with.
    setAccepted(false);
    setValues((previous) => ({ ...previous, ...next }));
  };

  const saveAddress = (address) => {
    const next = { ...values, ...address };
    setEditingAddress(false);
    change(address);
    if (isCompleteShipment(next)) quote({ order, shipment, values: next, rates });
  };

  const buy = async () => {
    setNotice(null);
    setBuying(true);
    changed.current = true;
    try {
      const bought = responseData(
        await LabelShipmentsAPI.purchase(shipment.id, {
          rate_id: rateId,
          terms_accepted: true,
          terms_version: LABEL_TERMS_VERSION,
        }),
      );
      setShipment(bought);
      if (bought.status === "draft") {
        clearRates();
        setNotice(tLabel("errors.purchase"));
      }
    } catch (error) {
      const { code, message: text, unanswered } = apiError(error);
      if (unanswered) {
        // The purchase may have gone through: show what the server knows instead of guessing.
        clearRates();
        await load(orderId).catch(() => {});
        setNotice(tLabel("errors.unanswered"));
      } else if (code === "RATE_EXPIRED") {
        await quote({ order, shipment, values, rates });
        setNotice((failure) => failure || tLabel("errors.rateExpired"));
      } else if (code === "INSUFFICIENT_BALANCE") setNotice(tLabel("errors.balance"));
      else if (code === "LABEL_TERMS_OUTDATED") setNotice(tLabel("errors.termsOutdated"));
      else if (code === "LABEL_MARKUP_MISSING") setNotice(tLabel("errors.markupMissing"));
      else if (STORE_CODES.includes(code)) setNotice(tLabel(`errors.${code}`));
      else {
        // The used price is gone after a failed purchase.
        clearRates();
        if (code === "LABEL_ORDER_ADDRESS_CHANGED") await load(orderId).catch(() => {});
        const known = code === "LABEL_ORDER_ADDRESS_CHANGED" || ORDER_CLOSED_CODES.includes(code);
        setNotice(known ? tLabel(`errors.${code}`) : text || tLabel("errors.purchase"));
      }
    } finally {
      setBuying(false);
      if (isEntityAdmin(user)) refreshWalletBalance(dispatch);
    }
  };

  const options = useMemo(
    () =>
      rates.map((rate) => ({
        value: rate.rate_id,
        label: [
          rate.carrier,
          `${rate.service_name} (${formatMoney(rate.price)})`,
          rate.delivery_days
            ? t("service.deliveryDaysLabelSelector", { days: rate.delivery_days })
            : null,
        ]
          .filter(Boolean)
          .join(" • "),
      })),
    [rates, t],
  );

  const selectedRate = rates.find((rate) => rate.rate_id === rateId);
  const price = selectedRate ? formatMoney(selectedRate.price) : "-";
  const finished = shipment && shipment.status !== "draft";
  const canBuy = Boolean(fresh && selectedRate && accepted && !quoting && !buying);
  const issues =
    order?.status === "missing_info" && !isCompleteShipment(values) ? order.issues : [];
  const recipient = values.ship_to_name
    ? addressLines({
        ...values,
        ship_to_city: values.ship_to_city || "-",
        ship_to_state: values.ship_to_state || "-",
        ship_to_postal_code: values.ship_to_postal_code || "-",
      })
    : [];

  return (
    <Modal
      open={Boolean(orderId)}
      onCancel={buying ? undefined : close}
      width={1280}
      title={t("title")}
      destroyOnHidden
      footer={[
        !finished && order ? (
          <Popconfirm
            key="buy"
            title={tLabel("new.confirmTitle")}
            description={tLabel("new.confirmDescription", { price })}
            okText={tLabel("new.confirmOk")}
            cancelText={tActions("cancel")}
            onConfirm={buy}
            disabled={!canBuy}
          >
            <Button type="primary" disabled={!canBuy} loading={buying}>
              {tOrders("actions.buyLabel")}
            </Button>
          </Popconfirm>
        ) : null,
        <Button key="close" onClick={close} disabled={buying}>
          {tActions("close")}
        </Button>,
      ]}
    >
      {loadFailed ? <ErrorState compact onRetry={() => open(orderId)} /> : null}
      {!order && !loadFailed ? <Skeleton active paragraph={{ rows: 8 }} /> : null}
      {order && finished ? (
        <>
          {notice ? <Alert type="warning" showIcon message={notice} /> : null}
          <PurchaseResult shipment={shipment} onChange={setShipment} />
        </>
      ) : null}
      {order && !finished ? (
        <div className="flex flex-col gap-6">
          {issues.length ? (
            <Alert
              type="info"
              showIcon
              message={tLabel("new.missingInfo")}
              description={issues.map((issue) => (
                <div key={issue}>{tOrders(`issues.${issue}`)}</div>
              ))}
            />
          ) : null}
          {notice ? <Alert type="warning" showIcon message={notice} /> : null}
          <OrderItems order={order} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {t("package.title")}
                </Typography.Title>
                <Button
                  icon={<ReloadOutlined />}
                  type="primary"
                  ghost
                  onClick={refresh}
                  loading={quoting}
                  disabled={buying}
                >
                  {t("package.refresh")}
                </Button>
              </div>
              {!fresh && !quoting && rates.length ? (
                <div className="text-xs text-orange-500">{t("package.warning")}</div>
              ) : null}
              <div className="grid grid-cols-2 gap-4 md:grid-cols-6">
                {PACKAGE_INPUTS.map(([field, label]) => (
                  <label
                    key={field}
                    className={`space-y-1 ${field.startsWith("weight") ? "md:col-span-3" : "md:col-span-2"}`}
                  >
                    <span className="block text-xs font-semibold uppercase tracking-wide text-text-secondary">
                      {t(`package.labels.${label}`)}
                    </span>
                    <InputNumber
                      min={0}
                      max={field === "weight_lb" ? 150 : field === "weight_oz" ? 2400 : 200}
                      precision={field === "weight_lb" ? 0 : 2}
                      style={{ width: "100%" }}
                      value={values[field]}
                      disabled={quoting || buying}
                      onChange={(value) => change({ [field]: value ?? undefined })}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {t("service.title")}
                </Typography.Title>
                <Typography.Text type="secondary">{t("service.subtitle")}</Typography.Text>
              </div>
              <Spin spinning={quoting}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  style={{ width: "100%" }}
                  aria-label={t("service.title")}
                  placeholder={t("service.placeholder")}
                  options={options}
                  value={rateId || undefined}
                  disabled={buying}
                  onChange={setRateId}
                  notFoundContent={
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={t("service.notFound")}
                    />
                  }
                />
              </Spin>
              {selectedRate ? (
                <div className="rounded-xl border border-dashed border-line bg-subtle p-4 text-sm text-text-secondary">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-text">
                      {selectedRate.carrier} • {selectedRate.service_name}
                    </span>
                    <span className="text-base font-semibold text-text">{price}</span>
                  </div>
                  {selectedRate.delivery_days ? (
                    <div className="text-xs">
                      {t("service.deliveryDaysLabel", { days: selectedRate.delivery_days })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-3">
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {t("address.title")}
                </Typography.Title>
                <Button
                  icon={<EditOutlined />}
                  type="text"
                  disabled={quoting || buying}
                  onClick={() => setEditingAddress(true)}
                >
                  {tActions("edit")}
                </Button>
              </div>
              <Divider style={{ margin: "16px 0" }} />
              <div className="space-y-1 text-sm text-text-secondary">
                <div className="font-semibold text-text">{values.ship_to_name || "-"}</div>
                {recipient.map((line, index) => (
                  <div key={index}>{line}</div>
                ))}
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-line bg-subtle p-4 shadow-inner">
              <div className="flex items-center justify-between text-sm">
                <span className="text-text-secondary">{t("summary.shipping")}</span>
                <span className="text-base font-semibold text-text">{price}</span>
              </div>
              <Divider style={{ margin: "8px 0" }} />
              <div className="flex items-center justify-between">
                <span className="text-lg font-semibold text-text">{t("summary.grandTotal")}</span>
                <span className="text-2xl font-bold text-text">{price}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-info-bg p-5">
            <div className="font-semibold text-text">{tLabel("terms.title")}</div>
            <p className="mt-1 mb-3 text-[13px] text-text-secondary">{tLabel("terms.body")}</p>
            <Checkbox
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              disabled={buying}
            >
              {tLabel("terms.accept")}
            </Checkbox>
          </div>
          <AddressModal
            open={editingAddress}
            values={values}
            onSave={saveAddress}
            onCancel={() => setEditingAddress(false)}
          />
        </div>
      ) : null}
    </Modal>
  );
}
