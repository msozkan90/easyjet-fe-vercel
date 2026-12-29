// src/utils/api.js
import http from "./http";
import {
  buildMultipartRequestConfig,
  ensureFormDataPayload,
  fetchBlobFile,
  fetchBlobFilePost,
} from "./apiHelpers";

export const api = {
  get: (url, params = {}, config = {}) =>
    http.get(url, { params, ...config }).then((r) => r.data),
  getBlob: (url, params = {}, config = {}) =>
    http.get(url, { params, responseType: "blob", ...config }).then((r) => r),
  post: (url, data = {}, config = {}) =>
    http.post(url, data, config).then((r) => r.data),
  put: (url, data = {}, config = {}) =>
    http.put(url, data, config).then((r) => r.data),
  patch: (url, data = {}, config = {}) =>
    http.patch(url, data, config).then((r) => r.data),
  postMultipart: (url, data = {}, config = {}) =>
    http
      .post(url, data, buildMultipartRequestConfig(config))
      .then((r) => r.data),
  putMultipart: (url, data = {}, config = {}) =>
    http
      .put(url, data, buildMultipartRequestConfig(config))
      .then((r) => r.data),
  del: (url, params = {}, config = {}) =>
    http.delete(url, { params, ...config }).then((r) => r.data),
};

export const CustomerGroupsAPI = {
  filterOptions: (params) => api.get("/customers/filter-options", params),
  list: () => api.get("/customers/groups"),
  create: (payload) => api.post("/customers/groups", payload),
  update: (id, payload) => api.put(`/customers/groups/${id}`, payload),
  remove: (id) => api.del(`/customers/groups/${id}`),
};

export const ShipmentReportAPI = {
  report: (payload) => api.post('/shipments/report', payload),
  dayDetail: (payload) => api.post('/shipments/report/day-detail', payload),
  filterOptions: () => api.get('/shipments/report/filter-options'),
  reportExport: (payload) => fetchBlobFilePost('/shipments/report/export', {
    data: payload, fallbackFilename: `shipment-report.${payload.format}`,
  }),
};

const sanitizeFilters = (filters) => {
  if (!filters || typeof filters !== "object") return undefined;
  const entries = Object.entries(filters).filter(
    ([, value]) =>
      value !== undefined &&
      value !== null &&
      value !== "" &&
      !(Array.isArray(value) && value.length === 0),
  );
  if (!entries.length) return undefined;
  return Object.fromEntries(entries);
};

const buildExportPayload = (params = {}) => {
  const payload = { ...(params || {}) };
  const normalizedFilters = sanitizeFilters(payload.filters);
  if (normalizedFilters) {
    payload.filters = normalizedFilters;
  } else {
    delete payload.filters;
  }
  return payload;
};

export const GenericListAPI = {
  list: (params, maybeFilters) => {
    const payload =
      typeof params === "string"
        ? {
            table_name: params,
            filters: sanitizeFilters(maybeFilters),
          }
        : {
            ...(params || {}),
            table_name: params?.table_name,
          };

    if (!payload?.table_name) {
      throw new Error("GenericListAPI.list requires a table_name");
    }

    const normalizedFilters = sanitizeFilters(payload.filters);
    if (normalizedFilters) {
      payload.filters = normalizedFilters;
    } else {
      delete payload.filters;
    }

    return api.post("/generic-list", payload);
  },
};

export const AuthAPI = {
  login: (payload) => api.post("/auth/login", payload),
  me: () => api.get("/auth/me"),
  logout: () => api.post("/auth/logout"),
};

export const DashboardAPI = {
  overview: (payload) => api.post("/dashboard/overview", payload),
  normalProductionUrgency: () => api.get("/dashboard/normal-production-urgency"),
  normalProductionUrgencyItems: (payload) =>
    api.post("/dashboard/normal-production-urgency/items", payload),
};

export const WalletAPI = {
  getBalance: () => api.get("/wallet"),
};

export const OrderSearchAPI = {
  resolve: (query) => api.get("/order-search/resolve", { query }),
};

export const TransactionsAPI = {
  list: (payload) => api.post("/transactions/list", payload),
};

export const FundingAccountsAPI = {
  list: (params = {}) => api.get("/funding-accounts", params),
  create: (payload) => api.post("/funding-accounts", payload),
  update: (id, payload) => api.put(`/funding-accounts/${id}`, payload),
  delete: (id) => api.del(`/funding-accounts/${id}`),
};

export const WalletTopupsAPI = {
  create: (payload, config = {}) =>
    api.postMultipart("/wallet/topups", payload, config),
  list: (payload) => api.post("/wallet/topups/list", payload),
  getById: (id) => api.get(`/wallet/topups/${id}`),
  cancel: (id, payload = {}) =>
    api.post(`/wallet/topups/${id}/cancel`, payload),
  approve: (id, payload = {}) =>
    api.post(`/wallet/topups/${id}/approve`, payload),
  reject: (id, payload) => api.post(`/wallet/topups/${id}/reject`, payload),
};

export const OrdersAPI = {
  //pre-order pool
  preList: (query) => api.post("/order-pools/list", query),
  preUpdate: (id, data) => api.put(`/order-pools/${id}`, data),
  preCancel: (id) => api.del(`/order-pools/${id}`),
  preRestore: (id) => api.post(`/order-pools/${id}/restore`),
  transferPreList: (query) => api.post("/transfer-order-pools/list", query),
  transferPreUpdate: (id, data) => api.put(`/transfer-order-pools/${id}`, data),
  transferPreCancel: (id) => api.del(`/transfer-order-pools/${id}`),
  transferPreRestore: (id) => api.post(`/transfer-order-pools/${id}/restore`),
  transferManualFetch: (data = {}) =>
    api.post("/transfer-order-pools/orders/manual", data),

  // order list
  create: (data) => api.post("/orders", data),
  createManual: (data) => api.post("/orders/manual", data),
  itemsList: (data) => api.post("/orders/items/list", data),
  pendingItemsList: (data) => api.post("/orders/items/pending/list", data),
  productionItemsList: (data) =>
    api.post("/orders/items/production/list", data),
  completedItemsList: (data) => api.post("/orders/items/completed/list", data),
  completedItems: (data) => api.post("/orders/items/completed/", data),
  recordScrap: (data) => api.post("/orders/items/scrap", data),
  workerCompletedItemsList: (data) =>
    api.post("/orders/items/worker/completed/list", data),
  shippedItemsList: (data) => api.post("/orders/items/shipped/list", data),
  workerShippedItemsList: (data) =>
    api.post("/orders/items/worker/shipped/list", data),
  shippedItems: (data) => api.post("/orders/items/shipped/", data),
  createRemakeShipmentLabel: (data) =>
    api.post("/orders/items/shipped/label", data),
  createRemakeShipmentLabelWithFile: (formData, config = {}) =>
    api.postMultipart("/orders/items/shipped/label", formData, config),
  affiliatedProductionItemsList: (data) =>
    api.post("/orders/items/affilated/production/list", data),
  affiliatedCompletedItemsList: (data) =>
    api.post("/orders/items/affilated/completed/list", data),
  affiliatedShippedItemsList: (data) =>
    api.post("/orders/items/affilated/shipped/list", data),
  cancelAffiliatedItem: (id) =>
    api.post(`/orders/items/${encodeURIComponent(id)}/affiliated-cancel`),
  cancelItemsList: (data) => api.post("/orders/items/cancel/list", data),
  update: (data) => api.put(`/orders/items`, data),
  rematchItem: (id, data) =>
    api.put(`/orders/items/${encodeURIComponent(id)}/rematch`, data),
  updateProductionNotes: (id, data) => api.put(`/orders/${encodeURIComponent(id)}/production-notes`, data),
  updateOrder: (id, data) => api.put(`/orders/update/${id}`, data),
  remove: (id) => api.del(`/orders/${id}`),

  //order Details
  details: (id) => api.get(`/orders/items/${id}`),
  orderDetail: (orderNumber) => api.get(`/orders/${encodeURIComponent(orderNumber)}`),
  purchasedLabels: (payload) => api.post("/orders/labels/list", payload),
  shipstationStatus: (id) => api.get(`/orders/${id}/shipstation-status`),
  markLabelShipped: (data) => api.post("/orders/labels/mark-shipped", data),
  replacePurchasedLabel: (data) => api.post("/orders/labels/replace", data),
  updateReplacementLabelAddress: (data) =>
    api.put("/orders/labels/replace/address", data),
  report: (payload) => api.post("/orders/report", payload),
  reportDayDetail: (payload) => api.post("/orders/report/day-detail", payload),
  reportExport: (payload) => fetchBlobFilePost('/orders/report/export', {
    data: payload, fallbackFilename: `order-report.${payload.format}`,
  }),
  saveDesign: (formData, config = {}) =>
    api.putMultipart("/orders/items", formData, config),
  designUploadProgress: (uploadId) =>
    api.get(`/orders/items/designs/progress/${encodeURIComponent(uploadId)}`),
  cancelDesignUpload: (uploadId) =>
    api.post(`/orders/items/designs/cancel/${encodeURIComponent(uploadId)}`),
  initDirectDesignUpload: (payload) =>
    api.post("/orders/items/designs/upload/init", payload),
  directDesignUploadPartUrls: (payload) =>
    api.post("/orders/items/designs/upload/part-urls", payload),
  completeDirectDesignUpload: (payload) =>
    api.post("/orders/items/designs/upload/complete", payload),
  abortDirectDesignUpload: (payload) =>
    api.post("/orders/items/designs/upload/abort", payload),
  deleteDesign: (id) => api.del(`/orders/items/designs/${id}`),
  sendToProduction: (data) => api.post("/orders/production", data),
  productionOptions: (data) => api.post("/orders/production/options", data),
  // { order_id, items: [{ id, quantity? }] } → package suggested from the variation package specs
  packageSuggestion: (data) => api.post("/orders/package-suggestion", data),
  sendToProductionWithLabel: (formData, config = {}) =>
    api.postMultipart("/orders/production", formData, config),

  DownloadPdf: (payload, config = {}) =>
    fetchBlobFilePost("/orders/download/pdf", {
      data: payload,
      config,
      fallbackFilename: "orders.pdf",
    }),

  designFlawOptions: (id) =>
    api.get(`/orders/items/${encodeURIComponent(id)}/design-flaw-options`),
  markDesignFlaw: (id, payload) =>
    api.post(`/orders/items/${encodeURIComponent(id)}/design-flaw`, payload),
  designFlawItemsList: (payload) =>
    api.post("/orders/items/design-flaws/list", payload),
  downloadDesignFlaws: (payload, config = {}) =>
    fetchBlobFilePost("/orders/design-flaws/download", {
      data: payload,
      config,
      fallbackFilename: "design-flaws.zip",
    }),

  // Label
  voidLabel: (data) => api.post("/orders/labels/void", data),
  resumeProductionLabelRecovery: (id) =>
    api.post(`/orders/production-label-recoveries/${encodeURIComponent(id)}/resume`),
  resolveProductionLabelRecovery: (id, data) =>
    api.post(`/orders/production-label-recoveries/${encodeURIComponent(id)}/resolve`, data),
  retryProductionLabelRecovery: (id) =>
    api.post(`/orders/production-label-recoveries/${id}/retry`),
};

export const OrdersPdfAPI = {
  list: (payload) => api.post("/orders-pdf/list", payload),
  get: (id) => api.get(`/orders-pdf/${encodeURIComponent(id)}`),
  downloadPdf: (id, config = {}) =>
    fetchBlobFile(`/orders-pdf/${encodeURIComponent(id)}/download`, {
      config,
      fallbackFilename: "orders.pdf",
    }),
  downloadOrderItemDesigns: (id, config = {}) =>
    fetchBlobFile(
      `/orders-pdf/${encodeURIComponent(id)}/order-item-designs/download`,
      {
        config,
        fallbackFilename: "orders-pdf-designs.zip",
      },
    ),
  create: (payload) => api.post("/orders-pdf", payload),
  update: (id, payload) =>
    api.put(`/orders-pdf/${encodeURIComponent(id)}`, payload),
  remove: (id) => api.del(`/orders-pdf/${encodeURIComponent(id)}`),
  designsList: (id, payload) =>
    api.post(`/orders-pdf/${encodeURIComponent(id)}/designs/list`, payload),
  downloadDesigns: (id, config = {}) =>
    fetchBlobFile(`/orders-pdf/${encodeURIComponent(id)}/designs/download`, {
      config,
      fallbackFilename: "orders-pdf-designs.zip",
    }),
  uploadDesigns: (payload, config = {}) =>
    api.postMultipart("/orders-pdf/designs", payload, config),
  uploadDesignProgress: (uploadId) =>
    api.get(`/orders-pdf/designs/progress/${encodeURIComponent(uploadId)}`),
  cancelDesignUpload: (uploadId) =>
    api.post(`/orders-pdf/designs/cancel/${encodeURIComponent(uploadId)}`),
  initDesignUpload: (payload) =>
    api.post("/orders-pdf/designs/upload/init", payload),
  designUploadPartUrls: (payload) =>
    api.post("/orders-pdf/designs/upload/part-urls", payload),
  completeDesignUpload: (payload) =>
    api.post("/orders-pdf/designs/upload/complete", payload),
  abortDesignUpload: (payload) =>
    api.post("/orders-pdf/designs/upload/abort", payload),
  updateDesign: (id, payload) =>
    api.put(`/orders-pdf/designs/${encodeURIComponent(id)}`, payload),
  downloadDesign: (id, config = {}) =>
    fetchBlobFile(`/orders-pdf/designs/${encodeURIComponent(id)}/download`, {
      config,
      fallbackFilename: "orders-pdf-design",
    }),
  deleteDesign: (id) =>
    api.del(`/orders-pdf/designs/${encodeURIComponent(id)}`),
};

export const OrdersDesignFlawsAPI = {
  list: (payload) => api.post("/orders-design-flaws/list", payload),
  get: (id) => api.get(`/orders-design-flaws/${encodeURIComponent(id)}`),
  downloadSourceDesigns: (id, config = {}) =>
    fetchBlobFile(
      `/orders-design-flaws/${encodeURIComponent(id)}/order-item-designs/download`,
      { config, fallbackFilename: "design-flaw-designs.zip" },
    ),
  designsList: (id, payload) =>
    api.post(
      `/orders-design-flaws/${encodeURIComponent(id)}/designs/list`,
      payload,
    ),
  downloadDesigns: (id, config = {}) =>
    fetchBlobFile(
      `/orders-design-flaws/${encodeURIComponent(id)}/designs/download`,
      { config, fallbackFilename: "design-flaw-designs.zip" },
    ),
  uploadDesigns: (payload, config = {}) =>
    api.postMultipart("/orders-design-flaws/designs", payload, config),
  uploadDesignProgress: (uploadId) =>
    api.get(
      `/orders-design-flaws/designs/progress/${encodeURIComponent(uploadId)}`,
    ),
  cancelDesignUpload: (uploadId) =>
    api.post(
      `/orders-design-flaws/designs/cancel/${encodeURIComponent(uploadId)}`,
    ),
  initDesignUpload: (payload) =>
    api.post("/orders-design-flaws/designs/upload/init", payload),
  designUploadPartUrls: (payload) =>
    api.post("/orders-design-flaws/designs/upload/part-urls", payload),
  completeDesignUpload: (payload) =>
    api.post("/orders-design-flaws/designs/upload/complete", payload),
  abortDesignUpload: (payload) =>
    api.post("/orders-design-flaws/designs/upload/abort", payload),
  updateDesign: (id, payload) =>
    api.put(`/orders-design-flaws/designs/${encodeURIComponent(id)}`, payload),
  downloadDesign: (id, config = {}) =>
    fetchBlobFile(
      `/orders-design-flaws/designs/${encodeURIComponent(id)}/download`,
      { config, fallbackFilename: "design-flaw-design" },
    ),
  deleteDesign: (id) =>
    api.del(`/orders-design-flaws/designs/${encodeURIComponent(id)}`),
};

export const TransferOrdersAPI = {
  create: (data) => api.post("/transfer-orders", data),
  createManual: (data) => api.post("/transfer-orders/manual", data),
  report: (payload) => api.post("/transfer-orders/report", payload),
  reportDayDetail: (payload) =>
    api.post("/transfer-orders/report/day-detail", payload),
  reportExport: (payload) => fetchBlobFilePost('/transfer-orders/report/export', {
    data: payload, fallbackFilename: `transfer-order-report.${payload.format}`,
  }),
  list: (payload) => api.post("/transfer-orders/list", payload),
  detail: (orderNumber) =>
    api.get(`/transfer-orders/${encodeURIComponent(orderNumber)}`),
  update: (id, data) => api.put(`/transfer-orders/${id}`, data),
  remove: (id) => api.del(`/transfer-orders/${id}`),
  itemsList: (payload) => api.post("/transfer-orders/items/list", payload),
  pendingItemsList: (payload) =>
    api.post("/transfer-orders/items/pending/list", payload),
  productionItemsList: (payload) =>
    api.post("/transfer-orders/items/production/list", payload),
  printedItemsList: (payload) =>
    api.post("/transfer-orders/items/printed/list", payload),
  shippedTransferItemsList: (payload) =>
    api.post("/transfer-orders/items/shipped/list", payload),
  customerPrintedItemsList: (payload) =>
    api.post("/transfer-orders/items/customer/printed/list", payload),
  customerShippedItemsList: (payload) =>
    api.post("/transfer-orders/items/customer/shipped/list", payload),
  affilatedProductionItemsList: (payload) =>
    api.post("/transfer-orders/items/affilated/production/list", payload),
  workerCompletedItemsList: (payload) =>
    api.post("/transfer-orders/items/worker/completed/list", payload),
  workerShippedItemsList: (payload) =>
    api.post("/transfer-orders/items/worker/shipped/list", payload),
  shipWorkerItems: (payload) =>
    api.post("/transfer-orders/items/worker/shipped", payload),
  workerShippingQuoteRates: (payload) =>
    api.post("/transfer-orders/items/worker/shipped/rates/quote", payload),
  updateWorkerShippingAddress: (payload) =>
    api.post("/transfer-orders/items/worker/shipped/address", payload),
  createWorkerShipmentLabel: (payload) =>
    api.post("/transfer-orders/items/worker/shipped/label", payload),
  voidWorkerShipmentLabel: (payload) =>
    api.post("/transfer-orders/items/worker/shipped/label/void", payload),
  validateProduction: (payload) =>
    api.post("/transfer-orders/production/validate", payload),
  productionShippingQuoteRates: (payload) =>
    api.post("/transfer-orders/production/label/rates/quote", payload),
  createProductionShipmentLabel: (payload) =>
    api.post("/transfer-orders/production/label", payload),
  updateProductionShippingAddress: (payload) =>
    api.post("/transfer-orders/production/label/address", payload),
  markWorkerItemsPrinted: (payload) =>
    api.post("/transfer-orders/items/completed-worker/printed", payload),
  workerCompletedDownloadUrl: (params = {}) => {
    const search = new URLSearchParams();
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value === null || value === undefined || value === "") return;
      search.set(String(key), String(value));
    });
    const base = String(http?.defaults?.baseURL || "").replace(/\/$/, "");
    const query = search.toString();
    return `${base}/transfer-orders/items/worker/completed/download${query ? `?${query}` : ""}`;
  },
  cancelItemsList: (payload) =>
    api.post("/transfer-orders/items/cancel/list", payload),
  paymentPendingList: (payload) =>
    api.post("/transfer-orders/payments/pending/list", payload),
  paymentProcessingList: (payload) =>
    api.post("/transfer-orders/payments/processing/list", payload),
  paymentCompletedList: (payload) =>
    api.post("/transfer-orders/payments/completed/list", payload),
  customerPaymentProcessingList: (payload) =>
    api.post("/transfer-orders/payments/customer/processing/list", payload),
  customerPaymentCompletedList: (payload) =>
    api.post("/transfer-orders/payments/customer/completed/list", payload),
  customerPaymentReceipt: (payload, config = {}) =>
    fetchBlobFilePost("/transfer-orders/payments/customer/processing/receipt", {
      data: payload,
      config,
      fallbackFilename: "transfer-payment-receipt.pdf",
    }),
  completedPaymentReceipt: (payload, config = {}) =>
    fetchBlobFilePost("/transfer-orders/payments/completed/receipt", {
      data: payload,
      config,
      fallbackFilename: "transfer-payment-invoice.pdf",
    }),
  completeCustomerPayment: (payload) =>
    api.post("/transfer-orders/payments/customer/processing/complete", payload),
  createPaymentRequest: (payload) =>
    api.post("/transfer-orders/payments/request", payload),
  sendToProduction: (payload, config = {}) =>
    api.postMultipart("/transfer-orders/production", payload, config),
  initDesignUpload: (payload) =>
    api.post("/transfer-orders/designs/upload/init", payload),
  designUploadPartUrls: (payload) =>
    api.post("/transfer-orders/designs/upload/part-urls", payload),
  completeDesignUpload: (payload) =>
    api.post("/transfer-orders/designs/upload/complete", payload),
  abortDesignUpload: (payload) =>
    api.post("/transfer-orders/designs/upload/abort", payload),
  uploadDesigns: (payload, config = {}) =>
    api.postMultipart("/transfer-orders/designs", payload, config),
  uploadDesignProgress: (uploadId) =>
    api.get(
      `/transfer-orders/designs/progress/${encodeURIComponent(uploadId)}`,
    ),
  deleteDesign: (id) =>
    api.del(`/transfer-orders/designs/${encodeURIComponent(id)}`),
  updateItem: (id, data) => api.put(`/transfer-orders/items/${id}`, data),
  removeItem: (id) => api.del(`/transfer-orders/items/${id}`),
};

export const RefundRemakeRequestsAPI = {
  list: (payload) => api.post("/refund-remake-requests/list", payload),
  details: (id) => api.get(`/refund-remake-requests/${id}`),
  create: (payload) => api.post("/refund-remake-requests", payload),
  updateStatus: (id, payload) =>
    api.post(`/refund-remake-requests/${id}/status`, payload),
  approveWithLabel: (id, payload) =>
    api.post(`/refund-remake-requests/${id}/approve-with-label`, payload),
  approveWithLabelWithFile: (id, formData, config = {}) =>
    api.postMultipart(
      `/refund-remake-requests/${id}/approve-with-label`,
      formData,
      config,
    ),
};

export const TransferRefundRemakeRequestsAPI = {
  list: (payload) => api.post("/transfer-orders/refund-remake/list", payload),
  details: (id) => api.get(`/transfer-orders/refund-remake/${id}`),
  create: (payload) => api.post("/transfer-orders/refund-remake", payload),
  updateStatus: (id, payload) =>
    api.post(`/transfer-orders/refund-remake/${id}/status`, payload),
};

export const AuditLogsAPI = {
  orderTimeline: (orderNumber, params = {}) =>
    api.get(`/audit-logs/orders/${encodeURIComponent(orderNumber)}`, params),
  transferOrderTimeline: (orderNumber, params = {}) =>
    api.get(
      `/audit-logs/transfer-orders/${encodeURIComponent(orderNumber)}`,
      params,
    ),
  userMetricsSummary: (params = {}) =>
    api.get("/audit-logs/user-metrics", params),
  userMetricLogs: (userId, params = {}) =>
    api.get(`/audit-logs/user-metrics/${encodeURIComponent(userId)}`, params),
};

// Sistem (EasyJet) etiket fiyatlari: NestShipper + Parkbey, tek listede `provider` alaniyla.
export const SystemLabelAPI = {
  quoteRates: (payload) => api.post("/system-labels/rates/quote", payload),
};

// Label-only shipments: customers buy shipping labels without any production order.
export const LabelShipmentsAPI = {
  list: (payload) => api.post("/label-shipments/list", payload),
  get: (id) => api.get(`/label-shipments/${id}`),
  create: (payload) => api.post("/label-shipments", payload),
  update: (id, payload) => api.put(`/label-shipments/${id}`, payload),
  remove: (id) => api.del(`/label-shipments/${id}`),
  rates: (id) => api.post(`/label-shipments/${id}/rates`),
  purchase: (id, payload) => api.post(`/label-shipments/${id}/purchase`, payload),
  void: (id) => api.post(`/label-shipments/${id}/void`),
  setManyShipped: (ids) => api.post("/label-shipments/shipped", { ids }),
  setShipped: (id, shipped) => api.put(`/label-shipments/${id}/shipped`, { shipped }),
  // System Admin only.
  resolve: (id, formData) => api.postMultipart(`/label-shipments/${id}/resolve`, formData),
  addAdjustment: (id, payload) => api.post(`/label-shipments/${id}/adjustments`, payload),
};

// Store orders of label service customers.
export const LabelOrdersAPI = {
  list: (payload) => api.post("/label-orders/list", payload),
  get: (id) => api.get(`/label-orders/${id}`),
  setPackage: (id, payload) => api.put(`/label-orders/${id}/package`, payload),
  setCancelled: (id, cancelled) => api.put(`/label-orders/${id}/cancelled`, { cancelled }),
  /** The linked store and the result of its last order pull. */
  store: () => api.get("/label-orders/store"),
  sync: () => api.post("/label-orders/sync"),
};

// Parkbey (DHL) manifest ve bekleyen etiket yonetimi (yalnizca system admin).
export const ParkbeyAPI = {
  listLabels: (payload) => api.post("/parkbey/labels/list", payload),
  createManifest: (labelId, payload = {}) =>
    api.post(`/parkbey/labels/${labelId}/manifests`, payload),
  downloadManifest: (manifestId) =>
    api.post(`/parkbey/manifests/${manifestId}/download`, {}),
  attachLabelFile: (labelId, formData, config = {}) =>
    api.postMultipart(`/parkbey/labels/${labelId}/label-file`, formData, config),
};

// --- NEW: Companies
export const CompaniesAPI = {
  list: (data) => api.post("/companies/list", data),
  forest: () => api.get("/companies/forest"),
  create: (data) => api.post("/companies", data),
  update: (id, data) => api.put(`/companies/${id}`, data),
  updateShippingStatus: (data) => api.put(`/companies/shipping/status`, data),
  remove: (id) => api.del(`/companies/${id}`),
};

// --- NEW: Company Admins
export const CompanyAdminsAPI = {
  list: (query) => api.post(`/users/list`, query),
  create: (data) => api.post(`/users`, data),
  update: (userId, data) => api.put(`/users/${userId}`, data),
  remove: (userId) => api.del(`/users/${userId}`),
};

// --- NEW: Partners
export const PartnersAPI = {
  list: (query) => api.post("/partners/list", query),
  create: (data) => api.post("/partners", data),
  update: (id, data) => api.put(`/partners/${id}`, data),
  remove: (id) => api.del(`/partners/${id}`),
};

// --- NEW: Partner Admins
export const PartnerAdminsAPI = {
  list: (query) => api.post(`/users/list`, query),
  create: (data) => api.post(`/users`, data),
  update: (userId, data) => api.put(`/users/${userId}`, data),
  remove: (userId) => api.del(`/users/${userId}`),
};

// --- NEW: Customers
export const CustomersAPI = {
  list: (query) => api.post("/customers/list", query),
  create: (data) => api.post("/customers", data),
  update: (id, data) => api.put(`/customers/${id}`, data),
  remove: (id) => api.del(`/customers/${id}`),
};

// --- NEW: Customer Admins
export const CustomerAdminsAPI = {
  list: (query) => api.post(`/users/list`, query),
  create: (data) => api.post(`/users`, data),
  update: (userId, data) => api.put(`/users/${userId}`, data),
  remove: (userId) => api.del(`/users/${userId}`),
};

// --- NEW: Products & Variations
export const ProductsAPI = {
  list: (query) => api.post("/products/list", query),
  create: (data) => api.post("/products", data),
  update: (id, data) => api.put(`/products/${id}`, data),
  remove: (id) => api.del(`/products/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/products/export", {
      data: payload,
      config,
      fallbackFilename: `products-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/products/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const TransferProductsAPI = {
  list: (query) => api.post("/transfer-products/list", query),
  create: (data) => api.post("/transfer-products", data),
  update: (id, data) => api.put(`/transfer-products/${id}`, data),
  remove: (id) => api.del(`/transfer-products/${id}`),
};

export const TransferProductPricesAPI = {
  list: (query) => api.post("/transfer-product-prices/list", query),
  assigned: (query) => api.post("/transfer-product-prices/assigned", query),
  create: (data) => api.post("/transfer-product-prices", data),
  update: (id, data) => api.put(`/transfer-product-prices/${id}`, data),
  remove: (id) => api.del(`/transfer-product-prices/${id}`),
};

export const ProductSizesAPI = {
  list: (query) => api.post("/product-sizes/list", query),
  create: (data) => api.post("/product-sizes", data),
  update: (id, data) => api.put(`/product-sizes/${id}`, data),
  remove: (id) => api.del(`/product-sizes/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-sizes/export", {
      data: payload,
      config,
      fallbackFilename: `product-sizes-template.${format}`,
    });
  },
  downloadTemplate: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-sizes/export-template", {
      data: payload,
      config,
      fallbackFilename: `product-sizes-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/product-sizes/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const ProductColorsAPI = {
  list: (query) => api.post("/product-colors/list", query),
  create: (data) => api.post("/product-colors", data),
  update: (id, data) => api.put(`/product-colors/${id}`, data),
  remove: (id) => api.del(`/product-colors/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-colors/export", {
      data: payload,
      config,
      fallbackFilename: `product-colors-template.${format}`,
    });
  },
  downloadTemplate: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-colors/export-template", {
      data: payload,
      config,
      fallbackFilename: `product-colors-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/product-colors/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const ProductPositionsAPI = {
  list: (query) => api.post("/product-positions/list", query),
  flatList: (query) => api.post("/product-positions/flat-list", query),
  create: (data, config) => api.post("/product-positions", data, config),
  update: (id, data, config) =>
    api.put(`/product-positions/${id}`, data, config),
  remove: (id) => api.del(`/product-positions/${id}`),
};

export const ProductAdditionalPricesAPI = {
  list: (query) => api.post("/product-additional-prices/list", query),
  create: (data) => api.post("/product-additional-prices", data),
  update: (id, data) => api.put(`/product-additional-prices/${id}`, data),
  remove: (id) => api.del(`/product-additional-prices/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-additional-prices/export", {
      data: payload,
      config,
      fallbackFilename: `product-additional-prices-template.${format}`,
    });
  },
  downloadTemplate: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-additional-prices/export-template", {
      data: payload,
      config,
      fallbackFilename: `product-additional-prices-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/product-additional-prices/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const ProductStockAPI = {
  list: (query) => api.post("/product-stocks/list", query),
  create: (data) => api.post("/product-stocks", data),
  update: (id, data) => api.put(`/product-stocks/${id}`, data),
  addStock: (id, data) => api.post(`/product-stocks/${id}/add-stock`, data),
  decreaseStock: (id, data) =>
    api.post(`/product-stocks/${id}/decrease-stock`, data),
  remove: (id) => api.del(`/product-stocks/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-stocks/export", {
      data: payload,
      config,
      fallbackFilename: `product-stocks-template.${format}`,
    });
  },
  downloadTemplate: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-stocks/export-template", {
      data: payload,
      config,
      fallbackFilename: `product-prices-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/product-stocks/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const ProductPricesAPI = {
  list: (query) => api.post("/product-prices/list", query),
  // Per-target editor: { customer_id } or { partner_id }.
  targets: () => api.get("/product-prices/targets"),
  targetPrices: (target) => api.get("/product-prices/target", target),
  saveTargetPrices: (data) => api.put("/product-prices/target", data),
  assigned: (query) => api.post("/product-prices/assigned", query),
  create: (data) => api.post("/product-prices", data),
  update: (id, data) => api.put(`/product-prices/${id}`, data),
  remove: (id) => api.del(`/product-prices/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-prices/export", {
      data: payload,
      config,
      fallbackFilename: `product-prices-template.${format}`,
    });
  },
  downloadTemplate: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-prices/export-template", {
      data: payload,
      config,
      fallbackFilename: `product-prices-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/product-prices/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const PricePackagesAPI = {
  list: () => api.get("/price-packages"),
  variations: () => api.get("/price-packages/variations"),
  targets: () => api.get("/price-packages/targets"),
  get: (id) => api.get(`/price-packages/${id}`),
  create: (data) => api.post("/price-packages", data),
  update: (id, data) => api.put(`/price-packages/${id}`, data),
  remove: (id) => api.del(`/price-packages/${id}`),
  preview: (id, target) => api.post(`/price-packages/${id}/preview`, target),
  apply: (id, data) => api.post(`/price-packages/${id}/apply`, data),
};

export const ProductMappersAPI = {
  list: (query) => api.post("/product-mappers/list", query),
  create: (data) => api.post("/product-mappers", data),
  update: (id, data) => api.put(`/product-mappers/${id}`, data),
  remove: (id) => api.del(`/product-mappers/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-mappers/export", {
      data: payload,
      config,
      fallbackFilename: `product-mappers-existing.${format}`,
    });
  },
  downloadTemplate: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/product-mappers/export-template", {
      data: payload,
      config,
      fallbackFilename: `product-mappers-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/product-mappers/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const CustomizationMappersAPI = {
  get: () => api.get("/customization-mappers"),
  update: (data) => api.put("/customization-mappers", data),
};

export const ProductVariationAPI = {
  list: () => api.get("/product-mappers/customer/products"),
};

export const ProductSizeMappersAPI = {
  list: (query) => api.post("/size-mappers/list", query),
  create: (data) => api.post("/size-mappers", data),
  update: (id, data) => api.put(`/size-mappers/${id}`, data),
  remove: (id) => api.del(`/size-mappers/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/size-mappers/export", {
      data: payload,
      config,
      fallbackFilename: `size-mappers-existing.${format}`,
    });
  },
  downloadTemplate: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/size-mappers/export-template", {
      data: payload,
      config,
      fallbackFilename: `size-mappers-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/size-mappers/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const ProductColorMappersAPI = {
  list: (query) => api.post("/color-mappers/list", query),
  create: (data) => api.post("/color-mappers", data),
  update: (id, data) => api.put(`/color-mappers/${id}`, data),
  remove: (id) => api.del(`/color-mappers/${id}`),
  downloadExists: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/color-mappers/export", {
      data: payload,
      config,
      fallbackFilename: `color-mappers-existing.${format}`,
    });
  },
  downloadTemplate: (params = {}, config = {}) => {
    const payload = buildExportPayload(params);
    const format = payload?.format || "csv";
    return fetchBlobFilePost("/color-mappers/export-template", {
      data: payload,
      config,
      fallbackFilename: `color-mappers-template.${format}`,
    });
  },
  import: (fileOrFormData, options = {}) => {
    const payload = ensureFormDataPayload(fileOrFormData, {
      fieldName: options.fieldName,
      additionalFields: options.additionalFields,
    });
    return api.postMultipart(
      `/color-mappers/import`,
      payload,
      options.config || options.multipartConfig,
    );
  },
};

export const CategoriesAPI = {
  list: () => api.get("/categories/list"),
  listWithSubCategories: () => api.get("/categories/list-with-sub-categories"),
};

export const SubCategoriesAPI = {
  list: (data) => api.post("/sub-categories/list", data),
  create: (data) => api.post("/sub-categories", data),
  update: (id, data) => api.put(`/sub-categories/${id}`, data),
  remove: (id) => api.del(`/sub-categories/${id}`),
};

export const ProfileAPI = {
  update: (id, data) => api.put(`/users/${id}`, data),
  changePassword: (data) => api.post(`/users/me/change-password`, data),
  uploadAvatar: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return http
      .post("/users/me/avatar", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },
};

export const EntityPermissionsAPI = {
  companyList: (query) => api.post("entity-permissions/company/list", query),
  getCompanyPermissions: (id) => api.get(`entity-permissions/company/${id}`),
  updateCompanyPermissions: (id, data) =>
    api.put(`entity-permissions/company/${id}`, data),

  partnerList: (query) => api.post("entity-permissions/partner/list", query),
  getPartnerPermissions: (id) => api.get(`entity-permissions/partner/${id}`),
  updatePartnerPermissions: (id, data) =>
    api.put(`entity-permissions/partner/${id}`, data),

  customerList: (query) => api.post("entity-permissions/customer/list", query),
  getCustomerPermissions: (id) => api.get(`entity-permissions/customer/${id}`),
  updateCustomerPermissions: (id, data) =>
    api.put(`entity-permissions/customer/${id}`, data),
};

export const ShipStationAPI = {
  // auth scope’a göre aktif credential
  get: () => api.get("/shipstation/credentials"),

  //manu
  // oluştur
  create: (data) => api.post("/shipstation/credentials", data),
  // data: { api_key: string, api_secret: string, label?: string }

  // GÜNCELLE
  update: (id, data) => api.put(`/shipstation/credentials/${id}`, data),
  remove: (id) => api.del(`/shipstation/credentials/${id}`),
  // data (update): { api_key?: string, api_secret?: string, label?: string, status?: "active"|"inactive" }

  storeList: () => api.get("/shipstation/store/list"),
  storeRefreshStatus: (storeId) =>
    api.get("/shipstation/store/refresh-status", { store_id: storeId }),
  refreshStore: (storeId) =>
    api.post("/shipstation/store/refresh", { store_id: storeId }),

  keyCheck: (data) => api.post("/shipstation/key/check", data),
  manualOrderGet: (data) => api.post(`/shipstation/orders/manual`, data),
  listApiSources: () => api.get("/shipstation/api-source/list"),
  quoteRates: (payload) => api.post("/shipstation/rates/quote", payload),
};

export const NotificationRulesAPI = {
  list: (payload) => api.post("/notifications/list", payload),
  create: (payload) => api.post("/notifications", payload),
  update: (id, payload) => api.put(`/notifications/${id}`, payload),
  remove: (id) => api.del(`/notifications/${id}`),
  listRecipientUsers: () => api.get("/notifications/recipient-users"),
};

export const ProductCatalogAPI = {
  list: (payload) => api.post("/product-catalog/list", payload),
  saveImage: (payload) => api.putMultipart("/product-catalog/image", payload),
  productImages: (productId) => api.get(`/product-catalog/products/${productId}/images`),
  // FormData: product_id, variations (JSON [{ size_id, color_id }]), image.
  saveImages: (payload) => api.putMultipart("/product-catalog/images", payload),
  customerProducts: (payload) => api.post("/product-prices/catalog/products", payload),
  customerCategories: () => api.get("/product-prices/catalog/categories"),
  customerProduct: (id) => api.get(`/product-prices/catalog/products/${id}`),
  partnerPrices: (payload) => api.post("/product-prices/partner-catalog", payload),
  partnerCustomerGroupPrices: (payload, groupId) => api.post("/product-prices/partner-customer-group-catalog", { ...payload, customer_group_id: groupId }),
  partnerCustomerPrices: (payload, customerId) => api.post("/product-prices/partner-customer-catalog", { ...payload, customer_id: customerId }),
};

export const ProductPackagesAPI = {
  list: () => api.get("/product-packages"),
  // { changes: [{ product_id, size_id, color_id, package: { package_type, length_in, width_in, height_in, weight_oz } | null }] }
  save: (payload) => api.put("/product-packages", payload),
};

export const ApiKeysAPI = {
  access: () => api.get("/api-keys/access"),
  list: () => api.get("/api-keys"),
  create: (payload) => api.post("/api-keys", payload),
  rotate: (id) => api.post(`/api-keys/${id}/rotate`),
  revoke: (id, reason) => api.post(`/api-keys/${id}/revoke`, reason ? { reason } : {}),
  requestLogs: (payload) => api.post("/api-keys/request-logs/list", payload),
  adminListGrants: (payload) => api.post("/api-keys/admin/grants/list", payload),
  adminUpsertGrant: (customerId, payload) =>
    api.put(`/api-keys/admin/grants/${customerId}`, payload),
  adminCustomerKeys: (customerId) => api.get(`/api-keys/admin/customers/${customerId}/keys`),
  adminRevoke: (id, reason) =>
    api.post(`/api-keys/admin/keys/${id}/revoke`, reason ? { reason } : {}),
  webhooks: {
    list: (environment) => api.get("/api-keys/webhooks", { environment }),
    create: (environment, payload) =>
      api.post("/api-keys/webhooks", payload, { params: { environment } }),
    update: (environment, id, payload) =>
      api.patch(`/api-keys/webhooks/${id}`, payload, { params: { environment } }),
    remove: (environment, id) => api.del(`/api-keys/webhooks/${id}`, { environment }),
    rotate: (environment, id) =>
      api.post(`/api-keys/webhooks/${id}/rotate-secret`, {}, { params: { environment } }),
    test: (environment, id) =>
      api.post(`/api-keys/webhooks/${id}/test`, {}, { params: { environment } }),
    deliveries: (environment, id, page = 1) =>
      api.get(`/api-keys/webhooks/${id}/deliveries`, { environment, page }),
    retry: (environment, id, deliveryId) =>
      api.post(
        `/api-keys/webhooks/${id}/deliveries/${deliveryId}/retry`,
        {},
        { params: { environment } },
      ),
  },
};

export const PublicApiDocsAPI = {
  openapi: () => api.get("/public-api/openapi.json"),
  info: () => api.get("/public-api/info"),
  postman: () =>
    fetchBlobFile("/public-api/postman.json", {
      fallbackFilename: "EasyJet-API-v1.postman_collection.json",
    }),
};
