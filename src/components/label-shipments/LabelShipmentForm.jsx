"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Checkbox,
  Empty,
  Form,
  Input,
  InputNumber,
  Radio,
  Result,
  Select,
  Skeleton,
  Spin,
} from "antd";
import { PlusOutlined, PrinterOutlined } from "@ant-design/icons";
import GooglePlacesAutocomplete from "@/components/common/forms/GooglePlacesAutocomplete";
import PageHeader from "@/components/ui/PageHeader";
import { ErrorState } from "@/components/ui/StateView";
import { useTranslations } from "@/i18n/use-translations";
import { LabelOrdersAPI, LabelShipmentsAPI } from "@/utils/api";
import { formatMoney } from "@/utils/formatMoney";
import { isEntityAdmin } from "@/utils/rbac";
import { refreshWalletBalance } from "@/utils/walletBalance";
import { TrackingNumber } from "./LabelShipmentDrawer";
import {
  apiError,
  LABEL_TERMS_VERSION,
  orderToFormValues,
  responseData,
  toFormValues,
  toPayload,
  totalOunces,
  US_STATE_OPTIONS,
} from "./labelShipment.helpers";
import usePrintShipmentLabel from "./usePrintShipmentLabel";

const LIST_PATH = "/dashboard/label-shipments";
const ORDERS_PATH = "/dashboard/label-orders?view=awaiting";
/** The order cannot get a label from here any more, so its prices are useless. */
const ORDER_CLOSED_CODES = ["LABEL_ORDER_CLOSED", "LABEL_ORDER_INTERNATIONAL", "LABEL_ORDER_HAS_LABEL"];
const POLL_MS = 5000;

const RESULT_STATUS = {
  label_ready: "success",
  shipped: "success",
  voided: "warning",
  void_pending: "warning",
  review: "warning",
  purchasing: "info",
};

/** Shown once a purchase started; keeps polling while the carrier has not answered yet. */
function PurchaseResult({ shipment, onChange, onNew }) {
  const t = useTranslations("dashboard.labelShipments");
  const { printLabel, printingId } = usePrintShipmentLabel();
  const pending = ["purchasing", "void_pending"].includes(shipment.status);
  const missingFile = shipment.void_reason === "label_file_missing";
  const key = missingFile && shipment.status !== "label_ready" ? "missing_file" : shipment.status;

  useEffect(() => {
    if (!pending) return undefined;
    const timer = setInterval(async () => {
      try {
        onChange(responseData(await LabelShipmentsAPI.get(shipment.id)));
      } catch {
        // The next tick tries again.
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [onChange, pending, shipment.id]);

  const ready = ["label_ready", "shipped"].includes(shipment.status);
  return (
    <Card>
      <Result
        status={RESULT_STATUS[shipment.status] || "info"}
        icon={shipment.status === "purchasing" ? <Spin size="large" /> : undefined}
        title={t(`result.${key}.title`, { number: shipment.number })}
        subTitle={
          ready ? (
            <div className="flex flex-col items-center gap-1">
              <span>
                {shipment.service_name} · {formatMoney(shipment.price)}
              </span>
              <TrackingNumber shipment={shipment} />
            </div>
          ) : (
            t(`result.${key}.description`)
          )
        }
        extra={[
          ready && shipment.label_url ? (
            <Button
              key="print"
              type="primary"
              icon={<PrinterOutlined />}
              loading={printingId === shipment.id}
              onClick={() => printLabel(shipment)}
            >
              {t("actions.print")}
            </Button>
          ) : null,
          shipment.order ? (
            <Link key="orders" href={ORDERS_PATH}>
              <Button>{t("actions.goToOrders")}</Button>
            </Link>
          ) : (
            <Button key="new" icon={<PlusOutlined />} onClick={onNew}>
              {t("actions.new")}
            </Button>
          ),
          <Link key="list" href={LIST_PATH}>
            <Button>{t("actions.goToList")}</Button>
          </Link>,
        ]}
      />
    </Card>
  );
}

function RateList({ rates, value, onChange }) {
  const t = useTranslations("dashboard.labelShipments.new");
  return (
    <Radio.Group
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="flex! flex-col gap-2"
      aria-label={t("ratesTitle")}
    >
      {rates.map((rate) => (
        <Radio
          key={rate.rate_id}
          value={rate.rate_id}
          className={`m-0! w-full rounded-lg border p-3! [&>span:last-child]:flex-1 ${
            rate.rate_id === value ? "border-brand-600 bg-brand-50" : "border-line"
          }`}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block font-medium text-text">{rate.service_name}</span>
              <span className="block text-xs text-text-secondary">
                {[
                  rate.carrier,
                  rate.delivery_days
                    ? t("deliveryDays", { count: rate.delivery_days })
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <span className="ej-mono text-base font-semibold text-text">
              {formatMoney(rate.price, { currency: rate.currency })}
            </span>
          </span>
        </Radio>
      ))}
    </Radio.Group>
  );
}

export default function LabelShipmentForm() {
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.labelShipments");
  const tOrders = useTranslations("dashboard.labelOrders");
  const router = useRouter();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id");
  const requestedOrderId = requestedId ? null : searchParams.get("order");
  const [form] = Form.useForm();
  const [shipment, setShipment] = useState(null);
  /** The store order a new shipment is for; a saved shipment knows its own. */
  const [order, setOrder] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [rates, setRates] = useState(null);
  const [rateId, setRateId] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [buying, setBuying] = useState(false);
  const [notice, setNotice] = useState(null);
  const [searchKey, setSearchKey] = useState(0);
  // Prices belong to the exact values they were asked for; edits make older answers useless.
  const revision = useRef(0);
  const openId = useRef(null);
  const ratesPanel = useRef(null);

  const clearRates = useCallback(() => {
    revision.current += 1;
    setRates(null);
    setRateId(null);
    setAccepted(false);
  }, []);

  const load = useCallback(
    async (id) => {
      setLoadFailed(false);
      try {
        const loaded = responseData(await LabelShipmentsAPI.get(id));
        setShipment(loaded);
        if (loaded.status === "draft") form.setFieldsValue(toFormValues(loaded));
      } catch {
        setLoadFailed(true);
      }
    },
    [form],
  );

  const loadOrder = useCallback(
    async (id) => {
      setLoadFailed(false);
      setOrder(null);
      try {
        const loaded = responseData(await LabelOrdersAPI.get(id));
        if (openId.current !== id) return;
        if (loaded.shipment) {
          router.replace(`${LIST_PATH}/new?id=${loaded.shipment.id}`);
          return;
        }
        setOrder(loaded);
        form.setFieldsValue(orderToFormValues(loaded));
      } catch {
        if (openId.current === id) setLoadFailed(true);
      }
    },
    [form, router],
  );

  // The URL decides what is open: losing its id (menu or "New shipment") starts an empty form.
  useEffect(() => {
    const previousId = openId.current;
    openId.current = requestedId || requestedOrderId;
    if (requestedId) {
      if (requestedId !== shipment?.id) load(requestedId);
      return;
    }
    if (previousId && previousId !== requestedOrderId) {
      clearRates();
      setShipment(null);
      setOrder(null);
      setLoadFailed(false);
      setNotice(null);
      form.resetFields();
      setSearchKey((value) => value + 1);
    }
    if (requestedOrderId && previousId !== requestedOrderId) loadOrder(requestedOrderId);
  }, [clearRates, form, load, loadOrder, requestedId, requestedOrderId, shipment?.id]);

  const startNew = () => router.replace(`${LIST_PATH}/new`);

  const quote = async (id) => {
    const asked = revision.current;
    const result = responseData(await LabelShipmentsAPI.rates(id));
    if (asked !== revision.current) return;
    setRates(result.rates);
    setRateId(result.rates[0]?.rate_id ?? null);
  };

  /** The server already put the store's new address on the draft. */
  const showStoreAddress = async (id) => {
    clearRates();
    await load(id);
    setNotice(t("errors.LABEL_ORDER_ADDRESS_CHANGED"));
  };

  const showPrices = async (values) => {
    clearRates();
    setNotice(null);
    setQuoting(true);
    let savedId = shipment?.id;
    try {
      const payload = toPayload(values);
      const saved = responseData(
        shipment
          ? await LabelShipmentsAPI.update(shipment.id, payload)
          : await LabelShipmentsAPI.create({
              ...payload,
              ...(order
                ? { label_order_id: order.id, order_address_version: order.address_version }
                : {}),
            }),
      );
      savedId = saved.id;
      setShipment(saved);
      // Keeps the draft open after a page refresh.
      if (!shipment) router.replace(`${LIST_PATH}/new?id=${saved.id}`, { scroll: false });
      await quote(saved.id);
    } catch (error) {
      const { code, message: text } = apiError(error);
      if (code === "LABEL_MARKUP_MISSING") setNotice(t("errors.markupMissing"));
      else if (code === "LABEL_ORDER_ADDRESS_CHANGED") await showStoreAddress(savedId);
      else if (ORDER_CLOSED_CODES.includes(code)) setNotice(t(`errors.${code}`));
      else setNotice(text || t("errors.rates"));
    } finally {
      setQuoting(false);
      // On phones the prices are below the form.
      ratesPanel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const buy = async () => {
    setNotice(null);
    setBuying(true);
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
        setNotice(t("errors.purchase"));
      }
    } catch (error) {
      const { code, message: text, unanswered } = apiError(error);
      if (unanswered) {
        // The purchase may have gone through: show what the server knows instead of guessing.
        await load(shipment.id);
        setNotice(t("errors.unanswered"));
      } else if (code === "RATE_EXPIRED") {
        clearRates();
        setNotice(t("errors.rateExpired"));
        await quote(shipment.id).catch((failure) =>
          apiError(failure).code === "LABEL_ORDER_ADDRESS_CHANGED"
            ? showStoreAddress(shipment.id)
            : undefined,
        );
      } else if (code === "INSUFFICIENT_BALANCE") {
        setNotice(t("errors.balance"));
      } else if (code === "LABEL_TERMS_OUTDATED") {
        setNotice(t("errors.termsOutdated"));
      } else if (code === "LABEL_MARKUP_MISSING") {
        setNotice(t("errors.markupMissing"));
      } else if (code === "LABEL_ORDER_ADDRESS_CHANGED") {
        await showStoreAddress(shipment.id);
      } else if (code === "LABEL_STORE_UNREACHABLE" || code === "LABEL_STORE_DISCONNECTED") {
        // The price stays valid; the same button tries again.
        setNotice(t(`errors.${code}`));
      } else if (ORDER_CLOSED_CODES.includes(code)) {
        clearRates();
        setNotice(t(`errors.${code}`));
      } else {
        // The used price is gone after a failed purchase.
        clearRates();
        setNotice(text || t("errors.purchase"));
      }
    } finally {
      setBuying(false);
      if (isEntityAdmin(user)) refreshWalletBalance(dispatch);
    }
  };

  const selectPlace = (place) => {
    if (place.country && place.country !== "US") {
      message.warning(t("errors.usOnly"));
      return;
    }
    form.setFieldsValue({
      ship_to_street1: place.street1,
      ship_to_street2: place.street2 || undefined,
      ship_to_city: place.city,
      ship_to_state: place.state,
      ship_to_postal_code: place.postalCode,
    });
    clearRates();
  };

  const orderNumber = shipment ? shipment.order?.number : order?.order_number;
  const listCrumb =
    orderNumber || requestedOrderId
      ? { title: t("new.ordersTitle"), href: ORDERS_PATH }
      : { title: t("title"), href: LIST_PATH };
  const header = (
    <PageHeader
      title={
        orderNumber
          ? t("new.orderTitle", { number: orderNumber })
          : shipment
            ? t("new.draftTitle", { number: shipment.number })
            : t("new.title")
      }
      description={t(orderNumber ? "new.orderDescription" : "new.description")}
      breadcrumb={[listCrumb, { title: orderNumber || t("new.title") }]}
    />
  );

  if (loadFailed) {
    return (
      <div>
        {header}
        <ErrorState
          onRetry={() => (requestedId ? load(requestedId) : loadOrder(requestedOrderId))}
        />
      </div>
    );
  }
  if (shipment && shipment.status !== "draft") {
    return (
      <div>
        <PageHeader
          title={shipment.number}
          breadcrumb={[listCrumb, { title: shipment.number }]}
        />
        <PurchaseResult shipment={shipment} onChange={setShipment} onNew={startNew} />
      </div>
    );
  }

  const required = [{ required: true, whitespace: true, message: t("new.required") }];
  const measure = {
    rules: [{ required: true, message: t("new.required") }],
  };
  const selectedRate = rates?.find((rate) => rate.rate_id === rateId);
  const loadingDraft = requestedId ? !shipment : Boolean(requestedOrderId) && !order;
  const issues = !shipment && order?.status === "missing_info" ? order.issues : [];

  return (
    <div>
      {header}
      {loadingDraft ? <Skeleton active paragraph={{ rows: 8 }} /> : null}
      <div
        className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(320px,2fr)]"
        hidden={loadingDraft}
        style={loadingDraft ? { display: "none" } : undefined}
      >
        <Card>
          {issues.length ? (
            <Alert
              className="mb-4!"
              type="info"
              showIcon
              message={t("new.missingInfo")}
              description={issues.map((issue) => (
                <div key={issue}>{tOrders(`issues.${issue}`)}</div>
              ))}
            />
          ) : null}
          <Form
            form={form}
            layout="vertical"
            requiredMark="optional"
            onFinish={showPrices}
            onValuesChange={clearRates}
            disabled={quoting || buying}
            scrollToFirstError
          >
            <h2 className="mt-0 mb-3 text-base font-semibold">{t("new.recipientTitle")}</h2>
            <Form.Item label={t("new.searchAddress")}>
              <GooglePlacesAutocomplete
                key={searchKey}
                placeholder={t("new.searchAddressPlaceholder")}
                onPlaceSelect={selectPlace}
              />
            </Form.Item>
            <Form.Item name="ship_to_name" label={t("new.name")} rules={required}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="ship_to_street1" label={t("new.street1")} rules={required}>
              <Input maxLength={400} />
            </Form.Item>
            <Form.Item name="ship_to_street2" label={t("new.street2")}>
              <Input maxLength={400} />
            </Form.Item>
            <div className="grid gap-x-3 sm:grid-cols-[2fr_1fr_1fr]">
              <Form.Item name="ship_to_city" label={t("new.city")} rules={required}>
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item
                name="ship_to_state"
                label={t("new.state")}
                rules={[{ required: true, message: t("new.required") }]}
              >
                <Select showSearch options={US_STATE_OPTIONS} />
              </Form.Item>
              <Form.Item
                name="ship_to_postal_code"
                label={t("new.postalCode")}
                rules={[
                  ...required,
                  { pattern: /^\s*\d{5}(-?\d{4})?\s*$/, message: t("new.postalCodeInvalid") },
                ]}
              >
                <Input maxLength={10} />
              </Form.Item>
            </div>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Form.Item name="ship_to_phone" label={t("new.phone")}>
                <Input maxLength={50} />
              </Form.Item>
              <Form.Item
                name="ship_to_email"
                label={t("new.email")}
                rules={[{ type: "email", message: t("new.emailInvalid") }]}
              >
                <Input maxLength={255} />
              </Form.Item>
            </div>

            <h2 className="mt-2 mb-3 text-base font-semibold">{t("new.packageTitle")}</h2>
            <div className="grid grid-cols-2 gap-x-3">
              <Form.Item name="weight_lb" label={t("new.weightLb")} required dependencies={["weight_oz"]}>
                <InputNumber min={0} max={150} precision={0} style={{ width: "100%" }} />
              </Form.Item>
              <Form.Item
                name="weight_oz"
                label={t("new.weightOz")}
                required
                dependencies={["weight_lb"]}
                rules={[
                  ({ getFieldsValue }) => ({
                    validator: () => {
                      const total = totalOunces(getFieldsValue(["weight_lb", "weight_oz"]));
                      return total > 0 && total <= 2400
                        ? Promise.resolve()
                        : Promise.reject(new Error(t("new.weightInvalid")));
                    },
                  }),
                ]}
              >
                <InputNumber min={0} precision={2} style={{ width: "100%" }} />
              </Form.Item>
            </div>
            <div className="grid grid-cols-3 gap-x-3">
              {["length_in", "width_in", "height_in"].map((name) => (
                <Form.Item key={name} name={name} label={t(`new.${name}`)} {...measure}>
                  <InputNumber min={0.1} max={200} precision={2} style={{ width: "100%" }} />
                </Form.Item>
              ))}
            </div>
            <Form.Item
              name="reference"
              label={t("new.reference")}
              extra={t("new.referenceHint")}
            >
              <Input maxLength={100} />
            </Form.Item>
            <Button
              type={rates ? "default" : "primary"}
              htmlType="submit"
              loading={quoting}
              block
            >
              {t("new.showPrices")}
            </Button>
          </Form>
        </Card>

        <div ref={ratesPanel} className="self-start lg:sticky lg:top-0">
          <Card title={t("new.ratesTitle")}>
            <div className="flex flex-col gap-4" aria-live="polite">
              {notice ? <Alert type="warning" showIcon message={notice} /> : null}
              {quoting ? <Skeleton active paragraph={{ rows: 4 }} /> : null}
              {!quoting && !rates ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("new.ratesEmpty")} />
              ) : null}
              {rates ? (
                <>
                  <RateList rates={rates} value={rateId} onChange={setRateId} />
                  <div className="rounded-lg border border-line bg-subtle p-3">
                    <div className="font-semibold text-text">{t("terms.title")}</div>
                    <p className="mt-1 mb-3 text-[13px] text-text-secondary">{t("terms.body")}</p>
                    <Checkbox
                      checked={accepted}
                      onChange={(event) => setAccepted(event.target.checked)}
                      disabled={buying}
                    >
                      {t("terms.accept")}
                    </Checkbox>
                  </div>
                  <Button
                    type="primary"
                    size="large"
                    block
                    loading={buying}
                    disabled={!accepted || !selectedRate}
                    onClick={buy}
                  >
                    {selectedRate
                      ? t("new.buy", { price: formatMoney(selectedRate.price) })
                      : t("new.buyDisabled")}
                  </Button>
                </>
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
