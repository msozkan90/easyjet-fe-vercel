"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  App as AntdApp,
  Button,
  Card,
  Col,
  Form,
  InputNumber,
  Modal,
  Radio,
  Row,
  Select,
  Space,
  Tabs,
  Typography,
  Upload,
} from "antd";
import { InboxOutlined, ReloadOutlined } from "@ant-design/icons";
import {
  labelRecoveryFromError,
  PurchaseRecoveryNotice,
  useOrderPurchaseRecovery,
} from "@/components/orders/PurchaseRecovery";
import { OrdersAPI, ShipStationAPI, SystemLabelAPI, WalletAPI } from "@/utils/api";
import { setBalance } from "@/redux/features/balanceSlice";
import { useTranslations } from "@/i18n/use-translations";
import { getQuotedShippingPrice, toProductionCarrierService } from "@/utils/productionCarrierService";

const SOURCES = {
  easyjet: "easyjet",
  company: "shipStationCompany",
  partner: "shipStationPartner",
  customer: "shipStationCustomer",
};
const FILE_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const idempotencyKey = () => crypto.randomUUID();
const rateKey = (rate) =>
  [rate?.provider, rate?.rateId, rate?.carrier, rate?.serviceCode || rate?.serviceName]
    .filter(Boolean)
    .join(":");

const initialMeasurements = (order) => {
  const weight = order?.weight || {};
  const dimensions = order?.dimensions || {};
  const units = String(weight?.units || "").toLowerCase();
  return {
    weightLb: ["lb", "lbs", "pound", "pounds"].includes(units) ? Number(weight.value) : null,
    weightOz: ["oz", "ounce", "ounces"].includes(units) ? Number(weight.value) : null,
    lengthIn: Number(dimensions?.length) || null,
    widthIn: Number(dimensions?.width) || null,
    heightIn: Number(dimensions?.height) || null,
  };
};

export default function RemakeShippingRatesModal({ open, order, onClose, onCreated }) {
  const { message } = AntdApp.useApp();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const t = useTranslations("dashboard.orders.shippingModal");
  const tActions = useTranslations("common.actions");
  const [form] = Form.useForm();
  const [mode, setMode] = useState("purchase");
  const [activeTab, setActiveTab] = useState("easyjet");
  const [rates, setRates] = useState([]);
  const [selectedRateKey, setSelectedRateKey] = useState(null);
  const [labelFiles, setLabelFiles] = useState([]);
  const [loadingRates, setLoadingRates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [requestKey, setRequestKey] = useState(idempotencyKey);
  const [packageSuggestion, setPackageSuggestion] = useState(null);
  const [recovery, setRecovery] = useOrderPurchaseRecovery(open, order?.order_number);
  const recoveryAction = recovery?.recovery_action;
  const recoveryActive = Boolean(recoveryAction && recoveryAction !== "retry");
  useEffect(() => {
    if (recoveryAction === "retry") setRequestKey(idempotencyKey());
  }, [recovery, recoveryAction]);

  const parent = user?.parent_entity || {};
  const company = parent?.company || user?.entity || {};
  const partner = parent?.partner || null;
  const customer = user?.entity?.entity_type === "customer" ? user.entity : null;
  const tabs = useMemo(() => {
    const result = [];
    if (company?.permissions?.CAN_USE_NS_SHIPMENT) {
      result.push({ key: "easyjet", label: t("service.tabs.easyjet") });
    }
    if (company?.has_shipstation_shipping && company?.permissions?.CAN_USE_SS_SHIPMENT) {
      result.push({
        key: "company",
        label: t("service.tabs.company", { name: company?.name || company?.entity_name || "Company" }),
      });
    }
    if (partner?.has_shipstation_shipping && partner?.permissions?.CAN_USE_SS_SHIPMENT) {
      result.push({
        key: "partner",
        label: t("service.tabs.partner", { name: partner?.name || partner?.entity_name || "Partner" }),
      });
    }
    if (customer?.has_shipstation_shipping && customer?.permissions?.CAN_USE_SS_SHIPMENT) {
      result.push({
        key: "customer",
        label: t("service.tabs.customer", {
          name: customer?.entity_name || "Customer",
        }),
      });
    }
    return result;
  }, [company, customer, partner, t]);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue(initialMeasurements(order));
    setMode("purchase");
    setRates([]);
    setSelectedRateKey(null);
    setLabelFiles([]);
    setRequestKey(idempotencyKey());
  }, [form, open, order]);

  // A complete package from the variation package specs replaces the order's values.
  useEffect(() => {
    setPackageSuggestion(null);
    const itemIds = (order?.items || []).map((item) => item?.id).filter(Boolean);
    if (!open || !order?.id || !itemIds.length) return undefined;
    let active = true;
    OrdersAPI.packageSuggestion({ order_id: order.id, items: itemIds.map((id) => ({ id })) })
      .then((response) => {
        if (!active) return;
        const suggestion = response?.data || null;
        setPackageSuggestion(suggestion);
        if (suggestion?.complete) {
          form.setFieldsValue({
            weightLb: null,
            weightOz: suggestion.weight_oz,
            lengthIn: suggestion.length_in,
            widthIn: suggestion.width_in,
            heightIn: suggestion.height_in,
          });
          setRates([]);
          setSelectedRateKey(null);
        }
      })
      .catch(() => {
        // The order's values stay; the operator can still enter the package.
      });
    return () => {
      active = false;
    };
  }, [form, open, order]);

  const missingPackageItems = useMemo(() => {
    if (!packageSuggestion || packageSuggestion.complete) return [];
    const missing = new Set(packageSuggestion.missing_item_ids || []);
    return (order?.items || [])
      .filter((item) => missing.has(item?.id))
      .map((item) =>
        [item?.product?.name || item?.product_name, item?.size?.name || item?.size_name, item?.color?.name || item?.color_name]
          .filter(Boolean)
          .join(" / "),
      );
  }, [order, packageSuggestion]);

  useEffect(() => {
    if (tabs.length && !tabs.some((tab) => tab.key === activeTab)) setActiveTab(tabs[0].key);
  }, [activeTab, tabs]);

  const selectedRate = rates.find((rate) => rateKey(rate) === selectedRateKey) || null;
  const address = [
    order?.ship_to_name,
    [order?.ship_to_street1, order?.ship_to_street2, order?.ship_to_street3].filter(Boolean).join(", "),
    [order?.ship_to_city, order?.ship_to_state, order?.ship_to_postal_code].filter(Boolean).join(", "),
    order?.ship_to_country,
  ].filter(Boolean);

  const getMeasurements = useCallback(async () => {
    const values = await form.validateFields();
    const hasLb = Number(values.weightLb) > 0;
    const hasOz = Number(values.weightOz) > 0;
    if (hasLb === hasOz) {
      message.warning(t("errors.weightRequired"));
      return null;
    }
    return values;
  }, [form, message, t]);

  const fetchRates = useCallback(async () => {
    if (!order?.id || !SOURCES[activeTab]) return;
    const values = await getMeasurements();
    if (!values) return;
    setLoadingRates(true);
    try {
      const payload = {
        order_id: order.id,
        item_ids: (order.items || []).map((item) => item.id).filter(Boolean),
        weightLb: values.weightLb || undefined,
        weightOz: values.weightOz || undefined,
        lengthIn: values.lengthIn,
        widthIn: values.widthIn,
        heightIn: values.heightIn,
      };
      const response =
        activeTab === "easyjet"
          ? await SystemLabelAPI.quoteRates({ ...payload, charge_to: "company" })
          : await ShipStationAPI.quoteRates({
              ...payload,
              entity_type: activeTab,
            });
      const list = Array.isArray(response?.data?.rates)
        ? response.data.rates
        : Array.isArray(response?.data)
          ? response.data
          : [];
      const sorted = [...list].sort((a, b) =>
        getQuotedShippingPrice(a, activeTab === "easyjet") -
        getQuotedShippingPrice(b, activeTab === "easyjet"));
      setRates(sorted);
      setSelectedRateKey(sorted[0] ? rateKey(sorted[0]) : null);
    } catch (error) {
      message.error(error?.response?.data?.error?.message || t("service.notFound"));
    } finally {
      setLoadingRates(false);
    }
  }, [activeTab, getMeasurements, message, order, t]);

  const submit = async (resume = false) => {
    if (!order?.id || (recoveryActive && !resume)) return;
    setSubmitting(true);
    try {
      let response;
      if (resume) {
        response = await OrdersAPI.resumeProductionLabelRecovery(recovery.attempt_id);
      } else if (mode === "upload") {
        const file = labelFiles[0]?.originFileObj || labelFiles[0];
        if (!file) {
          message.warning(t("upload.required"));
          return;
        }
        const payload = new FormData();
        payload.append("order_id", order.id);
        payload.append("idempotency_key", requestKey);
        payload.append("source", "self_label");
        payload.append("label_file", file);
        response = await OrdersAPI.createRemakeShipmentLabelWithFile(payload);
      } else {
        if (!selectedRate) return;
        const values = await getMeasurements();
        if (!values) return;
        response = await OrdersAPI.createRemakeShipmentLabel({
          order_id: order.id,
          idempotency_key: requestKey,
          source: SOURCES[activeTab],
          shipping_price: getQuotedShippingPrice(selectedRate, activeTab === "easyjet"),
          carrier_service: toProductionCarrierService(selectedRate),
          weight: {
            units: values.weightOz ? "ounces" : "pounds",
            value: Number(values.weightOz || values.weightLb),
            WeightUnits: 1,
          },
          dimensions: {
            units: "inches",
            length: Number(values.lengthIn),
            width: Number(values.widthIn),
            height: Number(values.heightIn),
          },
        });
      }
      try {
        const walletResponse = await WalletAPI.getBalance();
        const nextBalance = Number(walletResponse?.data?.balance ?? walletResponse?.data);
        if (Number.isFinite(nextBalance)) dispatch(setBalance(nextBalance));
      } catch {}
      message.success(t("actions.labelCreateSuccess"));
      onCreated?.(response?.data || {});
    } catch (error) {
      const details = labelRecoveryFromError(error);
      if (details) {
        setRecovery(details.recovery_action === "retry"
          ? { ...details, message: error?.response?.data?.error?.message }
          : details);
      } else {
        message.error(error?.response?.data?.error?.message || t("actions.labelCreateError"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={900}
      title={t("title")}
      footer={[
        <Button key="close" onClick={onClose}>{tActions("close")}</Button>,
        <Button
          key="submit"
          type="primary"
          loading={submitting}
          disabled={recoveryActive || (mode === "upload" ? !labelFiles.length : !selectedRate)}
          onClick={() => void submit()}
        >
          {t(recoveryAction === "retry" ? "actions.retryPurchase" : "actions.createShipmentLabel")}
        </Button>,
      ]}
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <PurchaseRecoveryNotice recovery={recovery} loading={submitting} onResume={() => void submit(true)} />
        <Card size="small" title={`${t("items.orderNumber")}: ${order?.order_number || "-"}`}>
          <Typography.Text>{address.join(" · ") || "-"}</Typography.Text>
        </Card>
        <Radio.Group
          optionType="button"
          buttonStyle="solid"
          value={mode}
          onChange={(event) => setMode(event.target.value)}
          options={[
            { value: "purchase", label: t("modes.purchase") },
            { value: "upload", label: t("modes.upload") },
          ]}
        />
        {mode === "upload" ? (
          <Upload.Dragger
            maxCount={1}
            fileList={labelFiles}
            beforeUpload={(file) => {
              if (!FILE_TYPES.has(file.type)) {
                message.error(t("upload.invalidType"));
                return Upload.LIST_IGNORE;
              }
              if (file.size > MAX_FILE_SIZE) {
                message.error(t("upload.invalidSize"));
                return Upload.LIST_IGNORE;
              }
              return false;
            }}
            onChange={({ fileList }) => setLabelFiles(fileList)}
          >
            <p className="ant-upload-drag-icon"><InboxOutlined /></p>
            <p>{t("upload.action")}</p>
            <p className="ant-upload-hint">{t("upload.help")}</p>
          </Upload.Dragger>
        ) : (
          <>
            {packageSuggestion?.complete ? (
              <div className="mb-3 space-y-1 text-xs">
                <div className="text-green-700">{t("package.fromVariations")}</div>
                {packageSuggestion.warnings?.includes("multiple_boxed_units") ? (
                  <div className="text-orange-500">{t("package.multipleBoxedUnits")}</div>
                ) : null}
              </div>
            ) : packageSuggestion?.missing_item_ids?.length ? (
              <div className="mb-3 space-y-1 text-xs text-text-secondary">
                <div>
                  {t("package.missingVariationPackages", {
                    count: packageSuggestion.missing_item_ids.length,
                  })}
                </div>
                {missingPackageItems.some(Boolean) ? (
                  <ul className="m-0 pl-4">
                    {missingPackageItems.filter(Boolean).map((name, index) => (
                      <li key={`${name}-${index}`}>{name}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            <Form
              form={form}
              layout="vertical"
              onValuesChange={() => {
                setRates([]);
                setSelectedRateKey(null);
              }}
            >
              <Row gutter={12}>
                {["weightLb", "weightOz", "lengthIn", "widthIn", "heightIn"].map((field) => (
                  <Col xs={12} md={field.startsWith("weight") ? 6 : 4} key={field}>
                    <Form.Item
                      name={field}
                      label={t(`package.labels.${field}`)}
                      rules={field.startsWith("weight") ? [] : [{ required: true }]}
                    >
                      <InputNumber min={0} style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                ))}
              </Row>
            </Form>
            <Tabs activeKey={activeTab} onChange={(key) => { setActiveTab(key); setRates([]); setSelectedRateKey(null); }} items={tabs} />
            <Space.Compact style={{ width: "100%" }}>
              <Select
                style={{ width: "100%" }}
                placeholder={t("service.placeholder")}
                value={selectedRateKey}
                onChange={setSelectedRateKey}
                options={rates.map((rate) => ({
                  value: rateKey(rate),
                  label: `${rate.carrier || "-"} · ${rate.serviceName || rate.serviceCode || "-"} · $${getQuotedShippingPrice(rate, activeTab === "easyjet").toFixed(2)}`,
                }))}
              />
              <Button icon={<ReloadOutlined />} loading={loadingRates} onClick={() => void fetchRates()}>
                {t("package.refresh")}
              </Button>
            </Space.Compact>
          </>
        )}
      </Space>
    </Modal>
  );
}
