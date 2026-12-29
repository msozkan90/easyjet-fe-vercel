"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  App as AntdApp,
  Button,
  Checkbox,
  Divider,
  Empty,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Spin,
  Tabs,
  Tag,
  Typography,
  Upload,
} from "antd";
import {
  EditOutlined,
  ReloadOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  labelRecoveryFromError,
  PurchaseRecoveryNotice,
  useOrderPurchaseRecovery,
} from "@/components/orders/PurchaseRecovery";
import { GuardedPreviewImage } from "@/components/common/media/ImagePreviewGate";
import {
  OrdersAPI,
  ShipStationAPI,
  SystemLabelAPI,
  WalletAPI,
} from "@/utils/api";
import { useTranslations } from "@/i18n/use-translations";
import { setBalance } from "@/redux/features/balanceSlice";
import {
  getQuotedShippingPrice,
  toProductionCarrierService,
} from "@/utils/productionCarrierService";

const normalizeNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const dimensionToInches = (dimensions, key) => {
  if (!dimensions) return null;
  const units = String(dimensions?.units || "").toLowerCase();
  const allowed = ["inch", "inches", "in"];
  if (units && !allowed.includes(units)) {
    return null;
  }
  return normalizeNumber(dimensions?.[key]);
};

const extractWeightByUnit = (weight) => {
  if (!weight) return { weightLb: null, weightOz: null };
  const value = Number(weight?.value);
  if (!Number.isFinite(value)) {
    return { weightLb: null, weightOz: null };
  }
  const units = String(weight?.units || "").toLowerCase();
  if (["ounce", "ounces", "oz"].includes(units)) {
    return { weightLb: null, weightOz: value };
  }
  if (["pound", "pounds", "lb", "lbs"].includes(units)) {
    return { weightLb: value, weightOz: null };
  }
  return { weightLb: null, weightOz: null };
};

const flattenOrderItems = (record) => {
  if (!record) return [];
  const items = [];
  if (record) {
    items.push(record);
  }
  if (Array.isArray(record?.children)) {
    record.children.forEach((child) => items.push(child));
  }
  return items;
};

const sumOrderItemWeights = (items = []) => {
  let totalOz = 0;
  let hasWeight = false;
  let hasLb = false;
  let hasOz = false;

  items.forEach((item) => {
    const weightSource = item?.order?.weight ?? item?.weight;
    const { weightLb, weightOz } = extractWeightByUnit(weightSource);
    if (weightLb !== null) {
      totalOz += weightLb * 16;
      hasWeight = true;
      hasLb = true;
    }
    if (weightOz !== null) {
      totalOz += weightOz;
      hasWeight = true;
      hasOz = true;
    }
  });

  if (!hasWeight) {
    return { weightLb: null, weightOz: null };
  }
  if (hasLb && !hasOz) {
    return { weightLb: totalOz / 16, weightOz: null };
  }
  return { weightLb: null, weightOz: totalOz };
};

const createQuoteDefaults = (record) => {
  const items = flattenOrderItems(record);
  const dimensions = record?.order?.dimensions;
  if (items.length > 1) {
    const baseWeight = sumOrderItemWeights(items);
    return {
      ...baseWeight,
      lengthIn: dimensionToInches(dimensions, "length"),
      widthIn: dimensionToInches(dimensions, "width"),
      heightIn: dimensionToInches(dimensions, "height"),
    };
  }
  const baseWeight = extractWeightByUnit(record?.order?.weight);
  return {
    ...baseWeight,
    lengthIn: dimensionToInches(dimensions, "length"),
    widthIn: dimensionToInches(dimensions, "width"),
    heightIn: dimensionToInches(dimensions, "height"),
  };
};

const sanitizeQuotePayload = (payload = {}) => {
  const result = {};
  Object.entries(payload).forEach(([key, value]) => {
    if (value === null || value === undefined) return;
    const numericValue = Number(value);
    if (!Number.isNaN(numericValue)) {
      result[key] = numericValue;
    }
  });
  return result;
};

const getRateKey = (rate) => {
  if (!rate) return undefined;
  return [
    // Ayni tasiyici/servis iki saglayicidan gelebilir; anahtar saglayiciyi da icermeli.
    rate.provider || "default",
    rate.carrier || "carrier",
    rate.carrierServiceId || rate.serviceCode || rate.serviceName || "service",
    rate.packageTypeId || "pkg",
  ].join("-");
};

const getRateAmountForSort = (rate, includePostageFee = false) => {
  const amount = Number(rate?.amount);
  return Number.isFinite(amount)
    ? getQuotedShippingPrice(rate, includePostageFee)
    : Number.POSITIVE_INFINITY;
};

const getSortedRates = (rates = [], includePostageFee = false) =>
  [...rates].sort(
    (a, b) =>
      getRateAmountForSort(a, includePostageFee) -
      getRateAmountForSort(b, includePostageFee),
  );

const extractBalanceValue = (response) => {
  const candidate = response?.data?.balance ?? response?.balance;
  const numeric = Number(candidate);
  return Number.isFinite(numeric) ? numeric : null;
};

const getVariationName = (item, key) => {
  const directValue = item?.[key];
  if (typeof directValue === "string" && directValue.trim()) {
    return directValue;
  }
  if (directValue?.name) {
    return directValue.name;
  }

  const snakeKey = `${key}_name`;
  const productKey = `product_${key}`;
  return item?.[snakeKey] || item?.[productKey]?.name || null;
};

const getProductName = (item) =>
  item?.product?.name || item?.product_name || item?.productName || null;

const getRequestedShippingService = (record) => {
  const rawOrder = record?.order?.raw_order ?? record?.raw_order;
  if (!rawOrder) return null;

  let parsedRawOrder = rawOrder;
  if (typeof rawOrder === "string") {
    try {
      parsedRawOrder = JSON.parse(rawOrder);
    } catch {
      return null;
    }
  }

  if (!parsedRawOrder || typeof parsedRawOrder !== "object") return null;
  const value = parsedRawOrder.requestedShippingService;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number") return String(value);
  return null;
};

const SERVICE_TABS = {
  EASYJET: "easyjet",
  COMPANY: "company",
  PARTNER: "partner",
  CUSTOMER: "customer",
};

const LABEL_MODES = {
  PURCHASE: "purchase_label",
  UPLOAD: "upload_label",
};

const FULFILLMENT_ACTIONS = {
  NEW: "new_shipment",
  REPLACE: "replace_label",
  REUSE: "reuse_label",
};

const LABEL_FILE_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);
const MAX_LABEL_FILE_SIZE = 20 * 1024 * 1024;

const createIdempotencyKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
        const value = Math.floor(Math.random() * 16);
        return (char === "x" ? value : (value & 0x3) | 0x8).toString(16);
      });

const createServiceEntry = () => ({
  rates: [],
  loading: false,
  selectedRateKey: null,
  isQuoteFresh: false,
  hasFetched: false,
});

const createInitialServiceState = () => ({
  [SERVICE_TABS.EASYJET]: createServiceEntry(),
  [SERVICE_TABS.COMPANY]: createServiceEntry(),
  [SERVICE_TABS.PARTNER]: createServiceEntry(),
  [SERVICE_TABS.CUSTOMER]: createServiceEntry(),
});

const ShippingRatesModal = ({
  open,
  record,
  onClose,
  formatAmount,
  onEditAddress,
  onSendSuccess,
  // Company approval of a shipped-order remake: same modal, but the purchase is handed to
  // approval.onApprove(payload) instead of sending the order to production. Items are the
  // remake request's order items; production options, fulfillment and self-label upload
  // do not apply because the remake order is created from the purchase.
  approval,
  // Company admin replacing an active label: same modal, purchase only. The responsible
  // entity is chosen here and the purchase is handed to replacement.onReplace(payload);
  // the old label is voided by the backend after the new one is bought.
  replacement,
}) => {
  const { message } = AntdApp.useApp();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const tCommon = useTranslations("common");
  const tCommonActions = useTranslations("common.actions");
  const tShipping = useTranslations("dashboard.orders.shippingModal");
  const [quoteValues, setQuoteValues] = useState(() =>
    createQuoteDefaults(record),
  );
  const [serviceState, setServiceState] = useState(() =>
    createInitialServiceState(),
  );
  const [activeServiceTab, setActiveServiceTab] = useState(
    SERVICE_TABS.EASYJET,
  );
  const [activeLabelMode, setActiveLabelMode] = useState(
    LABEL_MODES.PURCHASE,
  );
  const [labelFiles, setLabelFiles] = useState([]);
  const [sendingProduction, setSendingProduction] = useState(false);
  const [productionOptions, setProductionOptions] = useState(null);
  // Package suggested from the variations' package specs, and the options
  // request it belongs to (so auto quotes wait for it).
  const [packageSuggestion, setPackageSuggestion] = useState(null);
  const [settledOptionsKey, setSettledOptionsKey] = useState(null);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [fulfillmentAction, setFulfillmentAction] = useState(
    FULFILLMENT_ACTIONS.NEW,
  );
  const [targetShipmentId, setTargetShipmentId] = useState(null);
  const [reuseAcknowledged, setReuseAcknowledged] = useState(false);
  const [productionRequestKey, setProductionRequestKey] = useState(() =>
    createIdempotencyKey(),
  );
  const [responsibleEntity, setResponsibleEntity] = useState(null);

  const orderId = record?.order?.id ?? record?.order_id;
  const isApproval = Boolean(approval);
  const isReplacement = Boolean(replacement);
  // Approvals and replacements buy a label for items that are already produced: no
  // production options, fulfillment choice or self-label upload.
  const isLabelOnly = isApproval || isReplacement;
  // The quote must show the price of whoever is charged.
  const companyPays =
    isApproval || (isReplacement && responsibleEntity === "company");
  const [recovery, setRecovery] = useOrderPurchaseRecovery(
    open && !isApproval,
    record?.order?.order_number ?? record?.order_number,
  );
  const recoveryAction = recovery?.recovery_action;
  const recoveryActive = Boolean(recoveryAction && recoveryAction !== "retry");
  useEffect(() => {
    if (recoveryAction === "retry") setProductionRequestKey(createIdempotencyKey());
  }, [recovery, recoveryAction]);
  const quoteDefaults = useMemo(() => createQuoteDefaults(record), [record]);
  const requestedShippingService = useMemo(
    () => getRequestedShippingService(record),
    [record],
  );

  const parentEntity = user?.parent_entity || {};
  const companyInfo = parentEntity?.company;
  const partnerInfo = parentEntity?.partner;
  const customerInfo = user?.entity?.entity_type === "customer" ? user.entity : null;
  const hasCompanySSApi =
    Boolean(companyInfo?.has_shipstation_shipping) &&
    Boolean(companyInfo?.permissions?.CAN_USE_SS_SHIPMENT);
  const hasPartnerSSApi =
    Boolean(partnerInfo?.has_shipstation_shipping) &&
    Boolean(partnerInfo?.permissions?.CAN_USE_SS_SHIPMENT);
  const hasCustomerSSApi =
    Boolean(customerInfo?.has_shipstation_shipping) &&
    Boolean(customerInfo?.permissions?.CAN_USE_SS_SHIPMENT);
  const hasSystemApi = Boolean(companyInfo?.permissions?.CAN_USE_NS_SHIPMENT);

  const serviceTabs = useMemo(() => {
    const tabs = [];
    if (hasSystemApi) {
      tabs.push({
        key: SERVICE_TABS.EASYJET,
        label: tShipping("service.tabs.easyjet"),
      });
    }

    if (hasCompanySSApi) {
      tabs.push({
        key: SERVICE_TABS.COMPANY,
        label: tShipping("service.tabs.company", {
          name: companyInfo?.name || tCommon("none"),
        }),
      });
    }
    if (hasPartnerSSApi) {
      tabs.push({
        key: SERVICE_TABS.PARTNER,
        label: tShipping("service.tabs.partner", {
          name: partnerInfo?.name || tCommon("none"),
        }),
      });
    }
    if (hasCustomerSSApi) {
      tabs.push({
        key: SERVICE_TABS.CUSTOMER,
        label: tShipping("service.tabs.customer", {
          name: customerInfo?.entity_name || tCommon("none"),
        }),
      });
    }
    if (!isReplacement || !responsibleEntity) return tabs;
    // A company-responsible label is paid by the company: EasyJet or its own ShipStation.
    const allowed =
      responsibleEntity === "company"
        ? [SERVICE_TABS.EASYJET, SERVICE_TABS.COMPANY]
        : [SERVICE_TABS.EASYJET, SERVICE_TABS.COMPANY, SERVICE_TABS.PARTNER];
    return tabs.filter((tab) => allowed.includes(tab.key));
  }, [
    isReplacement,
    responsibleEntity,
    companyInfo?.name,
    hasCompanySSApi,
    hasPartnerSSApi,
    hasCustomerSSApi,
    customerInfo?.entity_name,
    partnerInfo?.name,
    tCommon,
    tShipping,
  ]);

  useEffect(() => {
    if (!serviceTabs.length) return;
    setActiveServiceTab((prev) => {
      const exists = serviceTabs.some((tab) => tab.key === prev);
      return exists ? prev : serviceTabs[0].key;
    });
  }, [serviceTabs]);

  const resetServiceState = useCallback(() => {
    setServiceState(createInitialServiceState());
  }, []);

  useEffect(() => {
    setQuoteValues(quoteDefaults);
  }, [quoteDefaults]);

  // Quotes belong to the address they were fetched for: an address edit drops them,
  // and the auto quote fetches again for the new address.
  const shipToKey = [
    record?.order?.ship_to_street1,
    record?.order?.ship_to_street2,
    record?.order?.ship_to_street3,
    record?.order?.ship_to_city,
    record?.order?.ship_to_state,
    record?.order?.ship_to_postal_code,
    record?.order?.ship_to_country,
  ].join("|");
  const shipToKeyRef = useRef(shipToKey);
  useEffect(() => {
    if (shipToKeyRef.current === shipToKey) return;
    shipToKeyRef.current = shipToKey;
    resetServiceState();
  }, [shipToKey, resetServiceState]);

  useEffect(() => {
    resetServiceState();
    setActiveLabelMode(LABEL_MODES.PURCHASE);
    setLabelFiles([]);
  }, [orderId, resetServiceState]);

  useEffect(() => {
    if (!open) {
      resetServiceState();
      setActiveLabelMode(LABEL_MODES.PURCHASE);
      setLabelFiles([]);
      setPackageSuggestion(null);
      setSettledOptionsKey(null);
      setResponsibleEntity(null);
    } else {
      setProductionRequestKey(createIdempotencyKey());
    }
  }, [open, resetServiceState]);

  const safeFormatAmount = useCallback(
    (value, fallback) =>
      typeof formatAmount === "function"
        ? formatAmount(value, fallback)
        : (value ?? fallback ?? "-"),
    [formatAmount],
  );

  const orderItems = useMemo(
    () =>
      approval
        ? approval.items || []
        : replacement
          ? replacement.items || []
          : flattenOrderItems(record),
    [approval, record, replacement],
  );
  const orderItemIds = useMemo(
    () => orderItems.map((item) => item?.id).filter(Boolean),
    [orderItems],
  );

  const optionsKey = useMemo(
    () =>
      open && !isLabelOnly && orderId && orderItemIds.length
        ? `${orderId}:${orderItemIds.join(",")}`
        : null,
    [open, isLabelOnly, orderId, orderItemIds],
  );
  // Remake approvals do not load production options; they ask for the package alone,
  // with the requested remake quantities.
  const approvalPackageKey = useMemo(
    () =>
      open && isLabelOnly && orderId && orderItemIds.length
        ? `approval:${orderId}:${orderItemIds.join(",")}`
        : null,
    [open, isLabelOnly, orderId, orderItemIds],
  );
  const suggestionKey = optionsKey ?? approvalPackageKey;
  // Derived (not an effect flag), so the first auto quote cannot run before it.
  const optionsSettled = !suggestionKey || settledOptionsKey === suggestionKey;

  useEffect(() => {
    if (!approvalPackageKey) return;
    let active = true;
    OrdersAPI.packageSuggestion({
      order_id: orderId,
      items: orderItems
        .filter((item) => item?.id)
        .map((item) => ({
          id: item.id,
          ...(Number(item?.quantity) > 0 ? { quantity: Number(item.quantity) } : {}),
        })),
    })
      .then((response) => {
        if (active) setPackageSuggestion(response?.data || null);
      })
      .catch(() => {
        // The ShipStation values stay; the operator can still enter the package.
        if (active) setPackageSuggestion(null);
      })
      .finally(() => {
        if (active) setSettledOptionsKey(approvalPackageKey);
      });
    return () => {
      active = false;
    };
  }, [approvalPackageKey, orderId, orderItems]);

  useEffect(() => {
    if (!optionsKey) return;
    let active = true;
    setOptionsLoading(true);
    OrdersAPI.productionOptions({ order_id: orderId, item_ids: orderItemIds })
      .then((response) => {
        if (!active) return;
        setProductionOptions(response?.data || null);
        setPackageSuggestion(response?.data?.package_suggestion || null);
        setFulfillmentAction(FULFILLMENT_ACTIONS.NEW);
        setTargetShipmentId(null);
        setReuseAcknowledged(false);
      })
      .catch((error) => {
        if (!active) return;
        setProductionOptions(null);
        setPackageSuggestion(null);
        message.error(
          error?.response?.data?.error?.message ||
            tShipping("fulfillment.optionsError"),
        );
      })
      .finally(() => {
        if (!active) return;
        setOptionsLoading(false);
        setSettledOptionsKey(optionsKey);
      });
    return () => {
      active = false;
    };
  }, [optionsKey, orderId, orderItemIds, message, tShipping]);

  // A complete suggestion replaces the ShipStation values; otherwise they stay.
  const suggestedQuoteValues = useMemo(() => {
    if (!suggestionKey || !packageSuggestion?.complete) return null;
    return {
      weightLb: null,
      weightOz: packageSuggestion.weight_oz,
      lengthIn: packageSuggestion.length_in,
      widthIn: packageSuggestion.width_in,
      heightIn: packageSuggestion.height_in,
    };
  }, [suggestionKey, packageSuggestion]);
  const initialQuoteValues = suggestedQuoteValues ?? quoteDefaults;

  useEffect(() => {
    if (suggestedQuoteValues) setQuoteValues(suggestedQuoteValues);
  }, [suggestedQuoteValues]);

  const missingPackageItems = useMemo(() => {
    if (!suggestionKey || packageSuggestion?.complete) return [];
    const missing = new Set(packageSuggestion?.missing_item_ids || []);
    return orderItems
      .filter((item) => missing.has(item?.id))
      .map((item) =>
        [
          getProductName(item),
          getVariationName(item, "size"),
          getVariationName(item, "color"),
        ]
          .filter(Boolean)
          .join(" / "),
      )
      .filter(Boolean);
  }, [suggestionKey, packageSuggestion, orderItems]);
  const missingPackageCount = packageSuggestion?.complete
    ? 0
    : (packageSuggestion?.missing_item_ids?.length ?? 0);

  const orderItemsTotal = useMemo(() => {
    const total = orderItems.reduce((sum, item) => {
      const price = Number(item?.price);
      return sum + (Number.isFinite(price) ? price : 0);
    }, 0);
    return Number(total.toFixed(4));
  }, [orderItems]);

  const fetchRates = useCallback(
    async (serviceKey, values) => {
      if (!orderId || !serviceKey) return;
      const payload = {
        order_id: orderId,
        item_ids: orderItemIds,
        // A replacement keeps its shipment, which may already be shipped: quote it
        // like a remake, without a fulfillment action.
        ...(isReplacement ? {} : { fulfillment_action: fulfillmentAction }),
        ...(targetShipmentId && !isReplacement
          ? { target_shipment_id: targetShipmentId }
          : {}),
        ...sanitizeQuotePayload(values),
      };
      setServiceState((prev) => {
        const prevEntry = prev[serviceKey] || createServiceEntry();
        return {
          ...prev,
          [serviceKey]: {
            ...prevEntry,
            loading: true,
            hasFetched: true,
          },
        };
      });
      try {
        let resp;
        if (serviceKey === SERVICE_TABS.EASYJET) {
          resp = await SystemLabelAPI.quoteRates(
            companyPays ? { ...payload, charge_to: "company" } : payload,
          );
        } else {
          resp = await ShipStationAPI.quoteRates({
            ...payload,
            entity_type: serviceKey,
          });
        }
        const fetchedRates = Array.isArray(resp?.data?.rates)
          ? resp.data.rates
          : Array.isArray(resp?.data)
            ? resp.data
            : [];
        // Iade/remake onayi kurtarma kaydi tutmaz; idempotency'si olmayan Parkbey orada kullanilamaz.
        const list = isApproval
          ? fetchedRates.filter((rate) => !rate?.provider || rate.provider === "nestshipper")
          : fetchedRates;
        const sortedRates = getSortedRates(list, serviceKey === SERVICE_TABS.EASYJET);
        const firstSortedRateKey = sortedRates.length
          ? getRateKey(sortedRates[0])
          : null;
        setServiceState((prev) => {
          const prevEntry = prev[serviceKey] || createServiceEntry();
          const hasPrev = list.some(
            (rate) => getRateKey(rate) === prevEntry.selectedRateKey,
          );
          return {
            ...prev,
            [serviceKey]: {
              ...prevEntry,
              rates: list,
              selectedRateKey: hasPrev
                ? prevEntry.selectedRateKey
                : firstSortedRateKey,
              isQuoteFresh: true,
              loading: false,
              hasFetched: true,
            },
          };
        });
      } catch (error) {
        message.error(
          error?.response?.data?.error?.message || "Kargo fiyatları alınamadı.",
        );
        setServiceState((prev) => {
          const prevEntry = prev[serviceKey] || createServiceEntry();
          return {
            ...prev,
            [serviceKey]: {
              ...prevEntry,
              loading: false,
              isQuoteFresh: false,
              hasFetched: true,
            },
          };
        });
      }
    },
    [
      companyPays,
      fulfillmentAction,
      isApproval,
      isReplacement,
      message,
      orderId,
      orderItemIds,
      targetShipmentId,
    ],
  );

  useEffect(() => {
    if (
      !open ||
      !record ||
      !orderId ||
      !activeServiceTab ||
      fulfillmentAction === FULFILLMENT_ACTIONS.REUSE
    )
      return;
    if (!serviceTabs.length) return;
    const isTabAvailable = serviceTabs.some(
      (tab) => tab.key === activeServiceTab,
    );
    if (!isTabAvailable) return;
    if (!optionsSettled) return;
    const currentService = serviceState[activeServiceTab];
    if (currentService?.hasFetched || currentService?.loading) return;
    fetchRates(activeServiceTab, initialQuoteValues);
  }, [
    activeServiceTab,
    fetchRates,
    initialQuoteValues,
    open,
    optionsSettled,
    orderId,
    record,
    serviceState,
    serviceTabs,
  ]);

  const handleRefresh = useCallback(() => {
    if (!orderId || !activeServiceTab) return;
    const isTabAvailable = serviceTabs.some(
      (tab) => tab.key === activeServiceTab,
    );
    if (!isTabAvailable) return;
    fetchRates(activeServiceTab, quoteValues);
  }, [activeServiceTab, fetchRates, orderId, quoteValues, serviceTabs]);

  const handleInputChange = useCallback((field, value) => {
    setQuoteValues((prev) => ({
      ...prev,
      [field]: value ?? null,
    }));
    setServiceState((prev) => {
      const next = {};
      Object.keys(prev).forEach((key) => {
        next[key] = {
          ...prev[key],
          isQuoteFresh: false,
        };
      });
      return next;
    });
  }, []);

  const activeServiceData =
    serviceState[activeServiceTab] || createServiceEntry();

  const selectedRate = useMemo(
    () =>
      activeServiceData.rates.find(
        (rate) => getRateKey(rate) === activeServiceData.selectedRateKey,
      ),
    [activeServiceData.rates, activeServiceData.selectedRateKey],
  );

  const selectedRateAmount = useMemo(
    () => getQuotedShippingPrice(selectedRate, activeServiceTab === SERVICE_TABS.EASYJET),
    [selectedRate, activeServiceTab],
  );
  const selectedTargetShipment = useMemo(
    () =>
      (productionOptions?.merge_targets || []).find(
        (shipment) => shipment.id === targetShipmentId,
      ) || null,
    [productionOptions?.merge_targets, targetShipmentId],
  );
  const previousShippingAmount = Number(
    selectedTargetShipment?.shipment_price || 0,
  );

  const selectedLabelFile =
    labelFiles[0]?.originFileObj ||
    (typeof File !== "undefined" && labelFiles[0] instanceof File
      ? labelFiles[0]
      : null);
  const isUploadMode = activeLabelMode === LABEL_MODES.UPLOAD;
  const isReuseMode = fulfillmentAction === FULFILLMENT_ACTIONS.REUSE;
  const requiresTarget = fulfillmentAction !== FULFILLMENT_ACTIONS.NEW;
  // A replacement only buys a label; the order items were paid for at production.
  const grandTotal =
    (isReplacement ? 0 : orderItemsTotal) +
    (isUploadMode || isReuseMode ? 0 : selectedRateAmount);
  const canSendToProduction =
    Boolean(orderId) &&
    Boolean(orderItemIds.length) &&
    (!isReplacement || Boolean(responsibleEntity)) &&
    (!requiresTarget || Boolean(targetShipmentId)) &&
    (isReuseMode
      ? reuseAcknowledged
      : isUploadMode
      ? Boolean(selectedLabelFile)
      : Boolean(selectedRate) &&
        selectedRateAmount > 0 &&
        activeServiceData.isQuoteFresh);

  const validateLabelFile = useCallback(
    (file) => {
      if (!LABEL_FILE_TYPES.has(file?.type)) {
        message.error(tShipping("upload.invalidType"));
        return Upload.LIST_IGNORE;
      }
      if (Number(file?.size || 0) > MAX_LABEL_FILE_SIZE) {
        message.error(tShipping("upload.invalidSize"));
        return Upload.LIST_IGNORE;
      }
      return false;
    },
    [message, tShipping],
  );

  const finishProduction = useCallback(async (result) => {
    if (!isReplacement) message.success(tShipping("actions.sendSuccess"));
    else if (result?.old_label_void_status === "voided")
      message.success(tShipping("replacement.success"));
    else message.warning(tShipping("replacement.voidPending"));
    try {
      const response = await WalletAPI.getBalance();
      const balance = extractBalanceValue(response);
      if (balance !== null) dispatch(setBalance(balance));
    } catch {}
    onSendSuccess();
  }, [dispatch, isReplacement, message, onSendSuccess, tShipping]);

  const handleProductionError = useCallback((error) => {
    const details = !isApproval && labelRecoveryFromError(error);
    if (details) {
      setRecovery(details.recovery_action === "retry"
        ? { ...details, message: error?.response?.data?.error?.message }
        : details);
    } else {
      message.error(error?.response?.data?.error?.message || tShipping("actions.sendError"));
    }
  }, [isApproval, message, setRecovery, tShipping]);

  const resumeProduction = async () => {
    setSendingProduction(true);
    try {
      const response = await OrdersAPI.resumeProductionLabelRecovery(recovery.attempt_id);
      await finishProduction(response?.data);
    } catch (error) {
      handleProductionError(error);
    } finally {
      setSendingProduction(false);
    }
  };

  const handleSendToProduction = useCallback(async () => {
    if (!orderId || recoveryActive) return;
    if (!isReuseMode && isUploadMode && !selectedLabelFile) {
      message.warning(tShipping("upload.required"));
      return;
    }
    if (!isReuseMode && !isUploadMode && !selectedRate) return;
    if (!isReuseMode && !isUploadMode && !activeServiceData.isQuoteFresh) {
      message.warning(tShipping("errors.mustRefreshRates"));
      return;
    }
    const oz = normalizeNumber(quoteValues.weightOz);
    const lb = normalizeNumber(quoteValues.weightLb);
    const weightValue =
      oz !== null && oz > 0 ? oz : lb !== null && lb > 0 ? lb * 16 : 0;

    setSendingProduction(true);
    let result;
    try {
      if (isReplacement) {
        const response = await replacement.onReplace({
          responsible_entity: responsibleEntity,
          carrier_service: toProductionCarrierService(selectedRate),
          idempotency_key: productionRequestKey,
          shipping_price: selectedRateAmount,
          weight: {
            units: "ounces",
            value: weightValue,
            WeightUnits: 1,
          },
          dimensions: {
            units: "inches",
            width: normalizeNumber(quoteValues.widthIn) ?? 0,
            height: normalizeNumber(quoteValues.heightIn) ?? 0,
            length: normalizeNumber(quoteValues.lengthIn) ?? 0,
          },
          source: (() => {
            if (activeServiceTab === SERVICE_TABS.EASYJET) return "easyjet";
            if (activeServiceTab === SERVICE_TABS.COMPANY)
              return "shipStationCompany";
            return "shipStationPartner";
          })(),
        });
        result = response?.data;
      } else if (isApproval && isUploadMode) {
        const payload = new FormData();
        payload.append("idempotency_key", productionRequestKey);
        payload.append("source", "self_label");
        payload.append("label_file", selectedLabelFile);
        await approval.onApprove(payload);
      } else if (isApproval) {
        await approval.onApprove({
          carrier_service: toProductionCarrierService(selectedRate),
          idempotency_key: productionRequestKey,
          shipping_price: selectedRateAmount,
          weight: {
            units: "ounces",
            value: weightValue,
            WeightUnits: 1,
          },
          dimensions: {
            units: "inches",
            width: normalizeNumber(quoteValues.widthIn) ?? 0,
            height: normalizeNumber(quoteValues.heightIn) ?? 0,
            length: normalizeNumber(quoteValues.lengthIn) ?? 0,
          },
          source: (() => {
            if (activeServiceTab === SERVICE_TABS.EASYJET) return "easyjet";
            if (activeServiceTab === SERVICE_TABS.COMPANY)
              return "shipStationCompany";
            if (activeServiceTab === SERVICE_TABS.PARTNER)
              return "shipStationPartner";
            return "shipStationCustomer";
          })(),
        });
      } else if (isReuseMode) {
        await OrdersAPI.sendToProduction({
          order_id: orderId,
          idempotency_key: productionRequestKey,
          item_ids: orderItemIds,
          order_price: orderItemsTotal,
          fulfillment_action: FULFILLMENT_ACTIONS.REUSE,
          target_shipment_id: targetShipmentId,
          acknowledge_label_reuse: true,
        });
      } else if (isUploadMode) {
        const payload = new FormData();
        payload.append("order_id", String(orderId));
        payload.append("idempotency_key", productionRequestKey);
        orderItemIds.forEach((id) => payload.append("item_ids", String(id)));
        payload.append("fulfillment_action", fulfillmentAction);
        if (targetShipmentId) {
          payload.append("target_shipment_id", targetShipmentId);
        }
        payload.append("order_price", String(orderItemsTotal));
        payload.append("source", "self_label");
        payload.append("label_file", selectedLabelFile);
        await OrdersAPI.sendToProductionWithLabel(payload);
      } else {
        const payload = {
          carrier_service: toProductionCarrierService(selectedRate),
          order_id: orderId,
          idempotency_key: productionRequestKey,
          item_ids: orderItemIds,
          fulfillment_action: fulfillmentAction,
          ...(targetShipmentId ? { target_shipment_id: targetShipmentId } : {}),
          shipping_price: selectedRateAmount,
          order_price: orderItemsTotal,
          weight: {
            units: "ounces",
            value: weightValue,
            WeightUnits: 1,
          },
          dimensions: {
            units: "inches",
            width: normalizeNumber(quoteValues.widthIn) ?? 0,
            height: normalizeNumber(quoteValues.heightIn) ?? 0,
            length: normalizeNumber(quoteValues.lengthIn) ?? 0,
          },
          source: (() => {
            if (activeServiceTab === SERVICE_TABS.EASYJET) return "easyjet";
            if (activeServiceTab === SERVICE_TABS.COMPANY)
              return "shipStationCompany";
            if (activeServiceTab === SERVICE_TABS.PARTNER)
              return "shipStationPartner";
            if (activeServiceTab === SERVICE_TABS.CUSTOMER)
              return "shipStationCustomer";
          })(),
        };
        await OrdersAPI.sendToProduction(payload);
      }
      await finishProduction(result);
    } catch (error) {
      handleProductionError(error);
    } finally {
      setSendingProduction(false);
    }
  }, [
    message,
    orderId,
    orderItemsTotal,
    activeServiceData.isQuoteFresh,
    isUploadMode,
    isReuseMode,
    activeServiceTab,
    quoteValues.heightIn,
    quoteValues.lengthIn,
    quoteValues.weightLb,
    quoteValues.weightOz,
    quoteValues.widthIn,
    selectedRate,
    selectedRateAmount,
    selectedLabelFile,
    fulfillmentAction,
    orderItemIds,
    targetShipmentId,
    productionRequestKey,
    recoveryActive,
    finishProduction,
    handleProductionError,
    isReplacement,
    replacement,
    responsibleEntity,
    dispatch,
    onClose,
    onSendSuccess,
    tShipping,
  ]);

  const renderAddress = () => {
    if (!record?.order) return tCommon("none");
    const order = record.order;
    const addressLines = [
      [order.ship_to_street1, order.ship_to_street2, order.ship_to_street3]
        .filter(Boolean)
        .join(", "),
      [order.ship_to_city, order.ship_to_state, order.ship_to_postal_code]
        .filter(Boolean)
        .join(", "),
      order.ship_to_country,
    ].filter(Boolean);
    return (
      <div className="space-y-1 text-sm text-text-secondary">
        <div className="font-semibold text-text">
          {order.bill_to_name || tCommon("none")}
        </div>
        {addressLines.length
          ? addressLines.map((line, idx) => (
              <div key={`${line}-${idx}`}>{line}</div>
            ))
          : tCommon("none")}
      </div>
    );
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={1280}
      title={
        isApproval
          ? tShipping("actions.approvalTitle")
          : isReplacement
            ? tShipping("replacement.title")
            : tShipping("title")
      }
      footer={[
        <Popconfirm
          key="send"
          title={tShipping(
            isReplacement
              ? "replacement.confirmTitle"
              : isApproval
              ? "actions.confirmApproveTitle"
              : isUploadMode
                ? "actions.confirmUploadTitle"
                : "actions.confirmSendTitle",
          )}
          description={tShipping(
            isReplacement
              ? `replacement.confirmDescription.${responsibleEntity || "customer"}`
              : isApproval
              ? "actions.confirmApproveDescription"
              : isUploadMode
                ? "actions.confirmUploadDescription"
                : "actions.confirmSendDescription",
          )}
          okText={tShipping(
            isReplacement
              ? "replacement.confirmOk"
              : isApproval
                ? "actions.confirmApproveOk"
                : "actions.confirmSendOk",
          )}
          cancelText={tCommonActions("cancel")}
          onConfirm={handleSendToProduction}
          disabled={recoveryActive || !canSendToProduction || sendingProduction}
        >
          <Button
            type="primary"
            disabled={recoveryActive || !canSendToProduction || sendingProduction}
            loading={sendingProduction}
          >
            {tShipping(
              recoveryAction === "retry"
                ? "actions.retryPurchase"
                : isReplacement
                  ? "replacement.submit"
                  : isApproval
                    ? "actions.approveWithLabel"
                    : "actions.sendToProduction",
            )}
          </Button>
        </Popconfirm>,
        <Button key="close" onClick={onClose} type="primary">
          {tCommonActions("close")}
        </Button>,
      ]}
    >
      {!record ? (
        <Empty description={tShipping("empty")} />
      ) : (
        <div className="space-y-6">
          <PurchaseRecoveryNotice recovery={recovery} loading={sendingProduction} onResume={resumeProduction} />
          <div className="rounded-xl border border-line bg-surface p-6">
            {requestedShippingService ? (
              <div className="mb-4">
                <Tag
                  color="cyan"
                  className="rounded-full font-semibold"
                  style={{
                    margin: 0,
                    padding: "7px 16px",
                    fontSize: 16,
                    lineHeight: 1.4,
                  }}
                >
                  {tShipping("items.requestedShippingService")}: {" "}
                  {requestedShippingService}
                </Tag>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-start gap-1">
                <div>
                  <Typography.Title level={4} style={{ margin: 0 }}>
                    {tShipping("items.title")}
                  </Typography.Title>
                  <Typography.Text type="secondary">
                    {tShipping("items.subtitle")}
                  </Typography.Text>
                </div>
                <div>
                  <Tag className="rounded-full" color="geekblue">
                    {tShipping("items.orderNumber")}:
                    {orderItems[0].order.order_number}
                  </Tag>
                </div>
                <div>
                  <Tag className="rounded-full" color="gold">
                    {tShipping("items.orderAmount")} : $
                    {safeFormatAmount(
                      orderItems[0].order.order_total,
                      tCommon("none"),
                    )}
                  </Tag>
                </div>
                <div>
                  <Tag className="rounded-full" color="red">
                    {tShipping("items.amountPaid")} : $
                    {safeFormatAmount(
                      orderItems[0].order.amount_paid,
                      tCommon("none"),
                    )}
                  </Tag>
                </div>
                <div>
                  <Tag className="rounded-full" color="orange">
                    {tShipping("items.taxAmount")} : $
                    {safeFormatAmount(
                      orderItems[0].order.tax_amount,
                      tCommon("none"),
                    )}
                  </Tag>
                </div>
                <div>
                  <Tag className="rounded-full" color="green">
                    {tShipping("items.shippingAmount")} : $
                    {safeFormatAmount(
                      orderItems[0].order.shipping_amount,
                      tCommon("none"),
                    )}
                  </Tag>
                </div>
              </div>
              <div className="text-right">
                <Typography.Text type="secondary" style={{ display: "block" }}>
                  {tShipping("items.total")}
                </Typography.Text>
                <Typography.Title level={4} style={{ margin: 0 }}>
                  $ {safeFormatAmount(orderItemsTotal, tCommon("none"))}
                </Typography.Title>
              </div>
            </div>
            <div className="mt-4 space-y-3 max-h-[285px] overflow-y-auto pr-1">
              {orderItems.map((item, index) => {
                const key = item?.id ?? `${item?.sku || "item"}-${index}`;
                const productName = getProductName(item);
                const sizeName = getVariationName(item, "size");
                const colorName = getVariationName(item, "color");
                const imageUrl =
                  item?.image_url ||
                  item?.image ||
                  item?.product_image ||
                  record?.image_url ||
                  "";
                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-subtle p-4"
                  >
                    <div className="h-10 w-10 overflow-hidden rounded-xl bg-surface">
                      {imageUrl ? (
                        <GuardedPreviewImage
                          src={imageUrl}
                          alt={item?.name || item?.sku || "order-item"}
                          openLabel={tCommonActions("open")}
                          emptyText={tShipping("items.noImage")}
                          preview={{ mask: tShipping("items.preview") }}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-ink-400">
                          {tShipping("items.noImage")}
                        </div>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                      <div className="font-semibold text-text">
                        {item?.name || item?.sku || tCommon("none")}
                      </div>
                      <div className="text-xs text-text-secondary">
                        SKU: {item?.sku || tCommon("none")}
                      </div>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                      <div className="font-semibold text-text">
                        {tShipping("items.quantity")} :{" "}
                        {item?.quantity || tCommon("none")}
                      </div>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                      <div className="font-semibold text-text">
                        {tShipping("items.size")} :{" "}
                        {sizeName || tCommon("none")}
                      </div>
                      <div className="font-semibold text-text">
                        {tShipping("items.color")} :{" "}
                        {colorName || tCommon("none")}
                      </div>
                      <div className="font-semibold text-text">
                        {tShipping("items.productName")}:{" "}
                        {productName || tCommon("none")}
                      </div>
                    </div>
                    <div className="text-base font-semibold text-text">
                      $ {safeFormatAmount(item?.price, tCommon("none"))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {isReplacement ? (
          <div className="rounded-xl border border-line bg-info-bg p-5 space-y-4">
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {tShipping("replacement.responsible.title")}
              </Typography.Title>
              <Typography.Text type="secondary">
                {tShipping("replacement.responsible.subtitle")}
              </Typography.Text>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Select
                placeholder={tShipping("replacement.responsible.placeholder")}
                value={responsibleEntity || undefined}
                onChange={(value) => {
                  setResponsibleEntity(value);
                  resetServiceState();
                }}
                options={["company", "customer"].map((value) => ({
                  value,
                  label: tShipping(`replacement.responsible.${value}`),
                }))}
              />
            </div>
            {responsibleEntity ? (
              <div className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-brand-800 space-y-2">
                <div>{tShipping(`replacement.responsible.${responsibleEntity}Help`)}</div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <span>
                    {tShipping("replacement.oldLabel")}: ${safeFormatAmount(replacement.previousShippingAmount, "0")}
                  </span>
                  <span>
                    {tShipping("fulfillment.newShipping")}: ${safeFormatAmount(selectedRateAmount, "0")}
                  </span>
                </div>
              </div>
            ) : null}
          </div>
          ) : isApproval ? null : (
          <div className="rounded-xl border border-line bg-info-bg p-5 space-y-4">
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {tShipping("fulfillment.title")}
              </Typography.Title>
              <Typography.Text type="secondary">
                {tShipping("fulfillment.subtitle")}
              </Typography.Text>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Select
                loading={optionsLoading}
                value={fulfillmentAction}
                onChange={(value) => {
                  setFulfillmentAction(value);
                  setTargetShipmentId(null);
                  setReuseAcknowledged(false);
                  resetServiceState();
                }}
                options={[
                  {
                    value: FULFILLMENT_ACTIONS.NEW,
                    label: tShipping("fulfillment.actions.new"),
                  },
                  {
                    value: FULFILLMENT_ACTIONS.REPLACE,
                    label: productionOptions?.allowed_actions?.includes(
                      FULFILLMENT_ACTIONS.REPLACE,
                    )
                      ? tShipping("fulfillment.actions.replace")
                      : `${tShipping("fulfillment.actions.replace")} — ${tShipping("fulfillment.noMergeTarget")}`,
                    disabled: !productionOptions?.allowed_actions?.includes(
                      FULFILLMENT_ACTIONS.REPLACE,
                    ),
                  },
                  {
                    value: FULFILLMENT_ACTIONS.REUSE,
                    label: productionOptions?.allowed_actions?.includes(
                      FULFILLMENT_ACTIONS.REUSE,
                    )
                      ? tShipping("fulfillment.actions.reuse")
                      : `${tShipping("fulfillment.actions.reuse")} — ${tShipping("fulfillment.noMergeTarget")}`,
                    disabled: !productionOptions?.allowed_actions?.includes(
                      FULFILLMENT_ACTIONS.REUSE,
                    ),
                  },
                ]}
              />
              {requiresTarget ? (
                <Select
                  placeholder={tShipping("fulfillment.targetPlaceholder")}
                  value={targetShipmentId || undefined}
                  onChange={setTargetShipmentId}
                  options={(productionOptions?.merge_targets || []).map(
                    (shipment) => ({
                      value: shipment.id,
                      label: `${shipment.shipment_number} • ${shipment.fulfillment_status} • $${safeFormatAmount(
                        shipment.shipment_price,
                        "0",
                      )}`,
                    }),
                  )}
                />
              ) : null}
            </div>
            {fulfillmentAction === FULFILLMENT_ACTIONS.REPLACE &&
            targetShipmentId ? (
              <div className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-brand-800 space-y-2">
                <div>{tShipping("fulfillment.replaceWarning")}</div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <span>
                    {tShipping("fulfillment.oldShipping")}: ${safeFormatAmount(previousShippingAmount, "0")}
                  </span>
                  <span>
                    {tShipping("fulfillment.newShipping")}: ${safeFormatAmount(selectedRateAmount, "0")}
                  </span>
                  <span>
                    {tShipping("fulfillment.refund")}: -${safeFormatAmount(previousShippingAmount, "0")}
                  </span>
                  <strong>
                    {tShipping("fulfillment.netCharge")}: ${safeFormatAmount(
                      selectedRateAmount - previousShippingAmount,
                      "0",
                    )}
                  </strong>
                </div>
              </div>
            ) : null}
            {isReuseMode ? (
              <div className="rounded-xl border border-danger/30 bg-danger-bg p-3 text-sm text-danger">
                <Checkbox
                  checked={reuseAcknowledged}
                  onChange={(event) =>
                    setReuseAcknowledged(event.target.checked)
                  }
                >
                  {tShipping("fulfillment.reuseAcknowledgement")}
                </Checkbox>
              </div>
            ) : null}
          </div>
          )}

          <Tabs
            style={{ display: isReuseMode ? "none" : undefined }}
            activeKey={activeLabelMode}
            onChange={setActiveLabelMode}
            items={[
              {
                key: LABEL_MODES.PURCHASE,
                label: tShipping("modes.purchase"),
                children: (
                  <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {tShipping("package.title")}
                </Typography.Title>
                <Button
                  icon={<ReloadOutlined />}
                  type="primary"
                  ghost
                  onClick={handleRefresh}
                  loading={activeServiceData.loading}
                >
                  {tShipping("package.refresh")}
                </Button>
              </div>
              {!activeServiceData.isQuoteFresh && selectedRate && (
                <div className="text-xs text-orange-500">
                  {tShipping("package.warning")}
                </div>
              )}
              {suggestedQuoteValues ? (
                <div className="space-y-1 text-xs">
                  <div className="text-green-700">
                    {tShipping("package.fromVariations")}
                  </div>
                  {packageSuggestion?.warnings?.includes(
                    "multiple_boxed_units",
                  ) ? (
                    <div className="text-orange-500">
                      {tShipping("package.multipleBoxedUnits")}
                    </div>
                  ) : null}
                </div>
              ) : suggestionKey && missingPackageCount ? (
                <div className="space-y-1 text-xs text-text-secondary">
                  <div>
                    {tShipping("package.missingVariationPackages", {
                      count: missingPackageCount,
                    })}
                  </div>
                  {missingPackageItems.length ? (
                    <ul className="m-0 pl-4">
                      {missingPackageItems.map((name, index) => (
                        <li key={`${name}-${index}`}>{name}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                    {tShipping("package.labels.weightLb")}
                  </div>
                  <InputNumber
                    min={0}
                    style={{ width: "100%" }}
                    value={quoteValues.weightLb}
                    onChange={(value) => handleInputChange("weightLb", value)}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                    {tShipping("package.labels.weightOz")}
                  </div>
                  <InputNumber
                    min={0}
                    style={{ width: "100%" }}
                    value={quoteValues.weightOz}
                    onChange={(value) => handleInputChange("weightOz", value)}
                  />
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                    {tShipping("package.labels.lengthIn")}
                  </div>
                  <InputNumber
                    min={0}
                    style={{ width: "100%" }}
                    value={quoteValues.lengthIn}
                    onChange={(value) => handleInputChange("lengthIn", value)}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                    {tShipping("package.labels.widthIn")}
                  </div>
                  <InputNumber
                    min={0}
                    style={{ width: "100%" }}
                    value={quoteValues.widthIn}
                    onChange={(value) => handleInputChange("widthIn", value)}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                    {tShipping("package.labels.heightIn")}
                  </div>
                  <InputNumber
                    min={0}
                    style={{ width: "100%" }}
                    value={quoteValues.heightIn}
                    onChange={(value) => handleInputChange("heightIn", value)}
                  />
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {tShipping("service.title")}
                </Typography.Title>
                <Typography.Text type="secondary">
                  {tShipping("service.subtitle")}
                </Typography.Text>
              </div>
              {serviceTabs.length ? (
                <Tabs
                  activeKey={activeServiceTab}
                  onChange={setActiveServiceTab}
                  items={serviceTabs.map((tab) => {
                    const currentService =
                      serviceState[tab.key] || createServiceEntry();
                    const sortedRates = getSortedRates(
                      currentService.rates,
                      tab.key === SERVICE_TABS.EASYJET,
                    );
                    const options = sortedRates.map((rate) => ({
                      value: getRateKey(rate),
                      label: `${rate.carrier || "-"} • ${
                        rate.serviceName || rate.serviceCode || "-"
                      } ($${safeFormatAmount(
                        getQuotedShippingPrice(rate, tab.key === SERVICE_TABS.EASYJET),
                        "-",
                      )})  ${
                        rate.deliveryDays
                          ? "• " +
                            tShipping("service.deliveryDaysLabelSelector", {
                              days: rate.deliveryDays,
                            })
                          : ""
                      }`,
                    }));
                    const currentSelected = sortedRates.find(
                      (rate) =>
                        getRateKey(rate) === currentService.selectedRateKey,
                    );
                    return {
                      key: tab.key,
                      label: tab.label,
                      children: (
                        <div className="space-y-4">
                          <Spin spinning={currentService.loading}>
                            <Select
                              placeholder={tShipping("service.placeholder")}
                              options={options}
                              style={{ width: "100%" }}
                              value={
                                currentService.selectedRateKey || undefined
                              }
                              onChange={(value) =>
                                setServiceState((prev) => ({
                                  ...prev,
                                  [tab.key]: {
                                    ...(prev[tab.key] || createServiceEntry()),
                                    selectedRateKey: value || null,
                                  },
                                }))
                              }
                              notFoundContent={
                                currentService.loading ? (
                                  <Spin size="small" />
                                ) : (
                                  tShipping("service.notFound")
                                )
                              }
                              showSearch
                              optionFilterProp="label"
                            />
                          </Spin>
                          {currentSelected ? (
                            <div className="rounded-xl border border-dashed border-line bg-subtle p-4 text-sm text-text-secondary">
                              <div className="flex flex-wrap justify-between gap-2">
                                <span className="font-semibold text-text">
                                  {currentSelected.carrier} •{" "}
                                  {currentSelected.serviceName ||
                                    currentSelected.serviceCode}
                                </span>
                                <span className="text-base font-semibold text-text">
                                  ${" "}
                                  {safeFormatAmount(
                                    getQuotedShippingPrice(
                                      currentSelected,
                                      tab.key === SERVICE_TABS.EASYJET,
                                    ),
                                    tCommon("none"),
                                  )}
                                </span>
                              </div>
                              {typeof currentSelected.description === "string" &&
                              currentSelected.description.trim() ? (
                                <p className="mb-1 mt-2 text-xs leading-relaxed text-text-secondary">
                                  {currentSelected.description.trim()}
                                </p>
                              ) : null}
                              {currentSelected.zone ? (
                                <div className="text-xs text-text-secondary">
                                  {tShipping("service.zoneLabel", {
                                    zone: currentSelected.zone,
                                  })}
                                </div>
                              ) : null}
                              {currentSelected.deliveryDays ? (
                                <div className="text-xs text-text-secondary">
                                  {tShipping("service.deliveryDaysLabel", {
                                    days: currentSelected.deliveryDays,
                                  })}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ),
                    };
                  })}
                />
              ) : null}
            </div>
                  </div>
                ),
              },
              isReplacement ? null : {
                key: LABEL_MODES.UPLOAD,
                label: tShipping("modes.upload"),
                children: (
                  <div className="rounded-xl border border-line bg-surface p-6">
                    <Typography.Title level={4} style={{ marginTop: 0 }}>
                      {tShipping("upload.title")}
                    </Typography.Title>
                    <Typography.Paragraph type="secondary">
                      {tShipping("upload.help")}
                    </Typography.Paragraph>
                    <Upload
                      accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                      maxCount={1}
                      fileList={labelFiles}
                      beforeUpload={validateLabelFile}
                      onChange={({ fileList }) =>
                        setLabelFiles(fileList.slice(-1))
                      }
                    >
                      <Button icon={<UploadOutlined />}>
                        {tShipping("upload.action")}
                      </Button>
                    </Upload>
                  </div>
                ),
              },
            ].filter(Boolean)}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-3">
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {tShipping("address.title")}
                </Typography.Title>
                {onEditAddress ? (
                  <Button
                    icon={<EditOutlined />}
                    type="text"
                    onClick={() => onEditAddress(record)}
                  >
                    {tCommonActions("edit")}
                  </Button>
                ) : null}
              </div>
              <Divider style={{ margin: "16px 0" }} />
              {renderAddress()}
            </div>

            <div className="rounded-xl border border-line p-4 shadow-inner space-y-4 bg-subtle">
              {isReplacement ? null : (
              <div className="flex items-center justify-between text-sm">
                <span className="text-text-secondary">
                  {tShipping("summary.orderTotal")}
                </span>
                <span className="text-base font-semibold text-text">
                  $ {safeFormatAmount(orderItemsTotal, tCommon("none"))}
                </span>
              </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-text-secondary">
                  {tShipping("summary.shipping")}
                </span>
                <span className="text-base font-semibold text-text">
                  ${" "}
                  {safeFormatAmount(
                    isUploadMode || isReuseMode ? 0 : selectedRateAmount,
                    tCommon("none"),
                  )}
                </span>
              </div>
              <Divider style={{ margin: "8px 0" }} />
              <div className="flex items-center justify-between">
                <span className="text-lg font-semibold text-text">
                  {tShipping("summary.grandTotal")}
                </span>
                <span className="text-2xl font-bold text-text">
                  $ {safeFormatAmount(grandTotal, tCommon("none"))}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default ShippingRatesModal;
