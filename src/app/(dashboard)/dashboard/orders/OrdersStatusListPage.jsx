"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import moment from "moment";
import dayjs from "dayjs";
import {
  App as AntdApp,
  Button,
  DatePicker,
  Input,
  Select,
  Space,
  Tooltip,
} from "antd";
import {
  SearchOutlined,
  CloseCircleOutlined,
  EyeOutlined,
  FileSearchOutlined,
  FormOutlined,
} from "@ant-design/icons";
import { GuardedPreviewImage } from "@/components/common/media/ImagePreviewGate";
import CrudTable from "@/components/common/table/CrudTable";
import RequireRole from "@/components/common/Access/RequireRole";
import { ProductVariationAPI } from "@/utils/api";
import { makeListRequest } from "@/utils/listPayload";
import { normalizeListAndMeta } from "@/utils/normalizeListAndMeta";
import { useTranslations } from "@/i18n/use-translations";
import { useSelector } from "react-redux";
import { fetchGenericList } from "@/utils/fetchGenericList";
import StatusTag from "@/components/ui/StatusTag";
import { formatAmount } from "@/utils/formatMoney";
import ProductionNoteModal from "@/components/orders/ProductionNoteModal";

const { RangePicker } = DatePicker;

const createDefaultToolbarFilters = () => ({
  order_number: "",
  sku: "",
  status: [],
  order_date: undefined,
});

const isReorderedOrder = (record) => {
  if (record?.is_reordered || record?.order?.is_reordered) return true;
  const rawOrder = record?.order?.raw_order || record?.raw_order;
  return Boolean(
    rawOrder && typeof rawOrder === "object" && rawOrder.reordered === true,
  );
};

export default function OrdersStatusListPage({
  listApiFn,
  allowedStatuses = [],
  enableStatusFilter = true,
  columnsBuilder,
  tableRefExternal,
  initialFilters: initialFiltersProp,
  requireRoles = ["companyAdmin", "customerAdmin"],
  productListFetcher,
  affilated,
  showCustomerColumn = false,
  showProductionAt = false,
  showPdfAt = false,
  enableProductionNotes = true,
  toolbarRight,
  defaultSort = [{ field: "order_date", direction: "asc" }],
}) {
  const { message } = AntdApp.useApp();
  const currentUser = useSelector((state) => state.auth.user);
  const t = useTranslations("dashboard.orders");
  const tCommonActions = useTranslations("common.actions");
  const skuFilterKey = affilated ? "affilated_sku" : "sku";
  const internalTableRef = useRef(null);
  const tableRef = tableRefExternal || internalTableRef;
  const [productVariations, setProductVariations] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [productionNoteOrder, setProductionNoteOrder] = useState(null);
  const isCompanyUser = (currentUser?.roles || []).some((role) =>
    [
      "companyadmin",
      "companycompletedworker",
      "companyshipmentworker",
    ].includes(String(role).toLowerCase()),
  );
  const shouldShowCustomerColumn = showCustomerColumn || isCompanyUser;
  const canEditProductionNotes = enableProductionNotes && isCompanyUser;
  const [quickFilters, setQuickFilters] = useState(() => {
    if (!initialFiltersProp) {
      return createDefaultToolbarFilters();
    }
    const next = { ...createDefaultToolbarFilters(), ...initialFiltersProp };
    if (affilated && initialFiltersProp?.affiliated_sku && !next.sku) {
      next.sku = initialFiltersProp.affiliated_sku;
    }
    return next;
  });

  const statusLabels = useMemo(
    () => ({
      newOrder: t("status.values.newOrder"),
      processing: t("status.values.processing"),
      pdf: t("status.values.pdf"),
      designFlaw: t("status.values.designFlaw"),
      completed: t("status.values.completed"),
      shipped: t("status.values.shipped"),
      waitingForDesign: t("status.values.waitingForDesign"),
      cancel: t("status.values.cancel"),
    }),
    [t],
  );

  const statusOptions = useMemo(() => {
    const source =
      Array.isArray(allowedStatuses) && allowedStatuses.length > 0
        ? allowedStatuses
        : Object.keys(statusLabels);
    return source.map((value) => ({
      value,
      label: statusLabels[value] || value,
    }));
  }, [allowedStatuses, statusLabels]);

  const normalizeProductList = useCallback((response) => {
    if (Array.isArray(response)) return response;
    const root = response?.data ?? response;
    if (Array.isArray(root)) return root;
    if (!root || typeof root !== "object") return [];
    const candidates = [
      root.list,
      root.items,
      root.results,
      root.data,
      root.payload,
      root.records,
    ];
    for (const candidate of candidates) {
      if (Array.isArray(candidate)) return candidate;
      if (
        candidate &&
        typeof candidate === "object" &&
        Array.isArray(candidate?.data)
      ) {
        return candidate.data;
      }
    }
    return [];
  }, []);

  const defaultProductListFetcher = useCallback(async () => {
    const resp = await ProductVariationAPI.list();
    return resp?.data || [];
  }, []);

  useEffect(() => {
    let active = true;
    const loadVariations = async () => {
      try {
        const fetcher = productListFetcher || defaultProductListFetcher;
        const resp = await fetcher();
        if (!active) return;
        setProductVariations(normalizeProductList(resp));
      } catch (error) {
        if (!active) return;
        message.error(
          error?.response?.data?.error?.message ||
            t("messages.loadVariationsError"),
        );
      }
    };
    loadVariations();
    return () => {
      active = false;
    };
  }, [
    defaultProductListFetcher,
    message,
    normalizeProductList,
    productListFetcher,
    t,
  ]);

  useEffect(() => {
    if (!shouldShowCustomerColumn) {
      setCustomers([]);
      return;
    }

    let active = true;
    const loadCustomers = async () => {
      try {
        const list = await fetchGenericList("customer");
        if (active) setCustomers(list);
      } catch (error) {
        if (!active) return;
        setCustomers([]);
        message.error(
          error?.response?.data?.error?.message ||
            t("messages.loadCustomersError"),
        );
      }
    };
    void loadCustomers();
    return () => {
      active = false;
    };
  }, [message, shouldShowCustomerColumn, t]);

  const productOptions = useMemo(() => {
    const map = new Map();
    (productVariations || []).forEach((product) => {
      if (!product?.id || map.has(product.id)) return;
      map.set(product.id, {
        value: product.id,
        label: product.name,
      });
    });
    return Array.from(map.values());
  }, [productVariations]);

  const sizeOptions = useMemo(() => {
    const map = new Map();
    (productVariations || []).forEach((product) => {
      (product?.sizes || []).forEach((size) => {
        if (!size?.id || map.has(size.id)) return;
        map.set(size.id, {
          value: size.id,
          label: size.name,
        });
      });
    });
    return Array.from(map.values());
  }, [productVariations]);

  const colorOptions = useMemo(() => {
    const map = new Map();
    (productVariations || []).forEach((product) => {
      (product?.colors || []).forEach((color) => {
        if (!color?.id || map.has(color.id)) return;
        map.set(color.id, {
          value: color.id,
          label: color.name,
        });
      });
    });
    return Array.from(map.values());
  }, [productVariations]);

  const customerOptions = useMemo(
    () =>
      customers
        .filter((customer) => customer?.id)
        .map((customer) => ({
          value: String(customer.id),
          label: customer.name || String(customer.id),
        }))
        .sort((left, right) => left.label.localeCompare(right.label)),
    [customers],
  );

  const baseRequest = useMemo(
    () =>
      makeListRequest(
        listApiFn,
        {
          defaultSort,
          filterTransform: (filters = {}) => {
            const next = { ...filters };
            if (allowedStatuses?.length) {
              const arr = Array.isArray(next.status)
                ? next.status
                : next.status
                  ? [next.status]
                  : [];
              const filtered = arr.filter((status) =>
                allowedStatuses.includes(status),
              );
              next.status = filtered.length ? filtered : undefined;
            }
            if (affilated && next.sku) {
              next.affiliated_sku = next.sku;
              delete next.sku;
            }
            const orderDate = next.order_date;
            if (orderDate?.gte || orderDate?.lte) {
              next.date_from = orderDate?.gte;
              next.date_to = orderDate?.lte;
            } else {
              delete next.date_from;
              delete next.date_to;
            }
            return next;
          },
        },
        normalizeListAndMeta,
      ),
    [affilated, allowedStatuses, defaultSort, listApiFn],
  );

  const annotateRows = useCallback(function markRows(
    items = [],
    parent = null,
    pdfAnchorId = null,
  ) {
    return (items || []).map((item) => {
      const hasChildren =
        Array.isArray(item?.children) && item.children.length > 0;
      // First pdf-status row of an order group: the one that offers the
      // group's packing slip.
      const anchorId = parent
        ? pdfAnchorId
        : ([item, ...(hasChildren ? item.children : [])].find(
            (row) => row?.status === "pdf",
          )?.id ?? null);
      const next = {
        ...item,
        __hasChildren: hasChildren,
        __isChild: Boolean(parent),
        __pdfGroupAnchorId: anchorId,
      };
      if (hasChildren) {
        next.children = markRows(item.children, next, anchorId);
      }
      return next;
    });
  }, []);

  const request = useCallback(
    async (params) => {
      const result = await baseRequest(params);
      return {
        ...result,
        list: annotateRows(result?.list || []),
      };
    },
    [annotateRows, baseRequest],
  );

  const formatDateTime = useCallback(
    (value) => (value ? moment(value).format("LLL") : t("common.none")),
    [t],
  );

  const applyFilterPatch = useCallback(
    (patch) => {
      tableRef.current?.setFilters?.(patch);
      tableRef.current?.setPage?.(1);
    },
    [tableRef],
  );

  const handleOrderNumberChange = useCallback(
    (event) => {
      const value = event?.target?.value ?? "";
      setQuickFilters((prev) => ({ ...prev, order_number: value }));
    },
    [skuFilterKey],
  );

  const handleSkuChange = useCallback((event) => {
    const value = event?.target?.value ?? "";
    setQuickFilters((prev) => ({ ...prev, sku: value }));
  }, []);

  const handleStatusChange = useCallback(
    (value) => {
      const arr = Array.isArray(value) ? value : value ? [value] : [];
      const filtered = allowedStatuses?.length
        ? arr.filter((status) => allowedStatuses.includes(status))
        : arr;
      setQuickFilters((prev) => ({ ...prev, status: filtered }));
    },
    [allowedStatuses],
  );

  const handleOrderDateChange = useCallback((range) => {
    let nextValue;
    if (range && range[0] && range[1]) {
      nextValue = {
        gte: range[0].startOf("day").toISOString(),
        lte: range[1].endOf("day").toISOString(),
      };
    }
    setQuickFilters((prev) => ({ ...prev, order_date: nextValue }));
  }, []);

  const handleFiltersSync = useCallback((nextFilters = {}) => {
    setQuickFilters((prev) => {
      const normalizedDate =
        nextFilters?.order_date &&
        nextFilters.order_date.gte &&
        nextFilters.order_date.lte
          ? {
              gte: nextFilters.order_date.gte,
              lte: nextFilters.order_date.lte,
            }
          : undefined;
      const nextState = {
        order_number: nextFilters?.order_number ?? "",
        sku: nextFilters?.[skuFilterKey] ?? "",
        status:
          Array.isArray(nextFilters?.status) && nextFilters.status.length
            ? [...nextFilters.status]
            : [],
        order_date: normalizedDate,
      };
      const dateEqual =
        (!prev.order_date && !nextState.order_date) ||
        (prev.order_date &&
          nextState.order_date &&
          prev.order_date.gte === nextState.order_date.gte &&
          prev.order_date.lte === nextState.order_date.lte);
      if (
        prev.order_number === nextState.order_number &&
        prev.sku === nextState.sku &&
        dateEqual &&
        prev.status.length === nextState.status.length &&
        prev.status.every((v, idx) => v === nextState.status[idx])
      ) {
        return prev;
      }
      return nextState;
    });
  }, []);

  const handleToolbarSearch = useCallback(() => {
    const payload = {
      order_number: quickFilters.order_number || "",
      [skuFilterKey]: quickFilters.sku || "",
      status:
        Array.isArray(quickFilters.status) && quickFilters.status.length
          ? [...quickFilters.status]
          : undefined,
      order_date: quickFilters.order_date
        ? { ...quickFilters.order_date }
        : undefined,
    };
    applyFilterPatch(payload);
  }, [applyFilterPatch, quickFilters, skuFilterKey]);

  const handleToolbarReset = useCallback(() => {
    const resetState = createDefaultToolbarFilters();
    setQuickFilters(resetState);
    const nextFilters = {
      ...resetState,
      [skuFilterKey]: resetState.sku,
    };
    if (affilated) {
      delete nextFilters.sku;
    }
    applyFilterPatch(nextFilters);
  }, [affilated, applyFilterPatch, skuFilterKey]);

  const orderDateRangeValue = useMemo(() => {
    if (quickFilters.order_date?.gte && quickFilters.order_date?.lte) {
      return [
        dayjs(quickFilters.order_date.gte),
        dayjs(quickFilters.order_date.lte),
      ];
    }
    return null;
  }, [quickFilters.order_date]);

  const columns = useMemo(() => {
    const showDetailAction = typeof columnsBuilder !== "function";
    const baseColumns = [
      {
        title: null,
        dataIndex: "id",
        width: 44,
        fixed: "left",
        render: (_, record) => {
          const parentOrderQuantity = record?.children?.length + 1 || null;
          if (parentOrderQuantity) {
            return (
              <span className="orders-cell-strong">
                ({parentOrderQuantity})
              </span>
            );
          } else {
            return null;
          }
        },
      },
      {
        title: t("columns.image"),
        dataIndex: "image_url",
        width: 80,
        fixed: "left",
        render: (value) =>
          value ? (
            <GuardedPreviewImage
              loading="lazy"
              src={value}
              alt="Item"
              openLabel={tCommonActions("open")}
              emptyText={t("common.none")}
              preview={{ mask: <EyeOutlined /> }}
              style={{
                maxWidth: "45px",
                maxHeight: "45px",
                objectFit: "contain",
              }}
            />
          ) : (
            t("common.none")
          ),
      },
      {
        title: t("columns.orderNumber"),
        dataIndex: "order_number",
        fixed: "left",
        width: 140,
        filter: {
          type: "text",
          placeholder: t("filters.searchOrderNumber"),
        },
        render: (_, record) => {
          const value = record?.order?.order_number || t("common.none");
          if (record?.__hasChildren || record?.__isChild) {
            return <span className="orders-cell-strong">{value}</span>;
          }
          return value;
        },
      },
      {
        title: t("columns.sku"),
        dataIndex: skuFilterKey,
        filter: {
          type: "text",
          placeholder: t("filters.searchSku"),
        },
        render: (value, record) => {
          const display = value || t("common.none");
          if (record?.__hasChildren || record?.__isChild) {
            return <span className="orders-cell-strong">{display}</span>;
          }
          return display;
        },
      },
      {
        title: t("columns.quantity"),
        dataIndex: "quantity",
        sorter: true,
        render: (value) => value ?? t("common.none"),
      },
      {
        title: t("columns.status"),
        dataIndex: "status",
        filter:
          enableStatusFilter && statusOptions.length
            ? {
                type: "multi",
                placeholder: t("filters.selectStatus"),
                options: statusOptions,
                width: 220,
              }
            : undefined,
        render: (value, record) => {
          if (!value) return t("common.none");
          const label = statusLabels[value] || value;
          return (
            <Space direction="vertical" size={2}>
              {isReorderedOrder(record) ? (
                <StatusTag tone="refund">{t("values.reordered")}</StatusTag>
              ) : null}
              <StatusTag status={value}>{label}</StatusTag>
            </Space>
          );
        },
      },
      {
        title: t("columns.options"),
        dataIndex: "options",
        render: (options) => {
          if (!Array.isArray(options) || options.length === 0) {
            return t("values.noOptions");
          }
          return (
            <Space direction="vertical" size={0}>
              {options.map((option, index) => {
                const name = option?.name ?? t("common.none");
                const value = option?.value ?? t("common.none");
                const key = `${name}-${value}-${index}`;
                const displayText = `${name}: ${value}`;
                return (
                  <Tooltip title={displayText} key={key}>
                    <span
                      style={{
                        display: "inline-block",
                        maxWidth: 240,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      <span style={{ fontWeight: "bold" }}>{name}: </span>
                      {value}
                    </span>
                  </Tooltip>
                );
              })}
            </Space>
          );
        },
      },
      {
        title: t("columns.product"),
        dataIndex: "product_id",
        filter: {
          type: "select",
          placeholder: t("filters.selectProduct"),
          options: productOptions,
          width: 240,
        },
        render: (_, record) => record?.product?.name || t("common.none"),
      },
      {
        title: t("columns.size"),
        dataIndex: "size_id",
        filter: {
          type: "select",
          placeholder: t("filters.selectSize"),
          options: sizeOptions,
          width: 240,
        },
        render: (_, record) => record?.size?.name || t("common.none"),
      },
      {
        title: t("columns.color"),
        dataIndex: "color_id",
        filter: {
          type: "select",
          placeholder: t("filters.selectColor"),
          options: colorOptions,
          width: 240,
        },
        render: (_, record) => record?.color?.name || t("common.none"),
      },
      {
        title: t("columns.price"),
        dataIndex: "price",
        sorter: true,
        render: (value) => formatAmount(value, t("common.none")),
      },
      ...(shouldShowCustomerColumn
        ? [
            {
              title: t("columns.customer"),
              dataIndex: "customer_id",
              filter: {
                type: "select",
                placeholder: t("filters.selectCustomer"),
                options: customerOptions,
                width: 240,
              },
              render: (_, record) =>
                record?.order?.customer?.name ||
                record?.customer?.name ||
                t("common.none"),
            },
          ]
        : []),
      {
        title: t("columns.customerName"),
        dataIndex: "bill_to_name",
        render: (_, record) => record?.order?.bill_to_name || t("common.none"),
      },
      {
        title: t("columns.orderDate"),
        dataIndex: "order_date",
        sorter: true,
        filter: {
          type: "dateRange",
          placeholder: t("filters.orderDateRange"),
        },
        render: (_, record) => formatDateTime(record?.order?.order_date),
      },
      ...(showProductionAt
        ? [
            {
              title: t("columns.productionAt"),
              dataIndex: "production_at",
              sorter: true,
              render: (value) => formatDateTime(value),
            },
          ]
        : []),
      ...(showPdfAt
        ? [
            {
              title: t("columns.pdfAt"),
              dataIndex: "pdf_at",
              sorter: true,
              filter: {
                type: "dateRange",
                placeholder: t("filters.pdfDateRange"),
              },
              render: (value) => formatDateTime(value),
            },
          ]
        : []),
      ...(showDetailAction
        ? [
            {
              title: t("columns.actions"),
              key: "actions",
              fixed: "right",
              width: 100,
              render: (_, record) => {
                if (record?.__isChild) return null;
                const orderNumber =
                  record?.order?.order_number || record?.order_number;
                if (!orderNumber) {
                  return t("common.none");
                }
                const detailHref = `/dashboard/order/detail/${encodeURIComponent(orderNumber)}`;
                return (
                  <Tooltip title={t("actions.viewDetail")}>
                    <Button icon={<FileSearchOutlined />} href={detailHref} />
                  </Tooltip>
                );
              },
            },
          ]
        : []),
    ];

    const builtColumns =
      typeof columnsBuilder === "function"
        ? columnsBuilder(baseColumns)
        : baseColumns;
    const productionNoteColumn = {
      title: t("columns.productionNote"),
      key: "production_notes",
      width: 220,
      fixed: "right",
      render: (_, record) => {
        const note = record?.order?.production_notes;
        if (!note) return t("common.none");
        return (
          <Tooltip
            title={
              <div
                style={{
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                  maxHeight: 320,
                  overflowY: "auto",
                }}
              >
                {note}
              </div>
            }
          >
            <span
              style={{
                display: "block",
                width: 196,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {note}
            </span>
          </Tooltip>
        );
      },
    };
    const finalColumns = canEditProductionNotes
      ? builtColumns.flatMap((column) =>
          column.key !== "actions"
            ? [column]
            : [
                productionNoteColumn,
                {
                  ...column,
                  width: (column.width || 100) + 40,
                  render: (value, record, index) => (
                    <Space size="small">
                      {column.render?.(value, record, index)}
                      {record?.order?.id ? (
                        <Tooltip title={t("actions.addProductionNote")}>
                          <Button
                            icon={<FormOutlined />}
                            aria-label={t("actions.addProductionNote")}
                            onClick={() => setProductionNoteOrder(record.order)}
                          />
                        </Tooltip>
                      ) : null}
                    </Space>
                  ),
                },
              ],
        )
      : builtColumns;

    return [
      {
        title: "",
        dataIndex: "__expander",
        key: "__expander",
        width: 36,
        className: "orders-expand-column",
        render: () => null,
      },
      ...finalColumns,
    ];
  }, [
    colorOptions,
    customerOptions,
    formatDateTime,
    columnsBuilder,
    canEditProductionNotes,
    productOptions,
    sizeOptions,
    statusLabels,
    statusOptions,
    skuFilterKey,
    shouldShowCustomerColumn,
    showProductionAt,
    showPdfAt,
    t,
    tCommonActions,
  ]);

  const getRowClassName = useCallback((record, _index, indent = 0) => {
    const baseClasses = [];
    if (record?.__hasChildren || record?.__isChild) {
      baseClasses.push("orders-nested-row");
    }
    if (record?.__hasChildren) {
      baseClasses.push("orders-parent-row");
    } else if (record?.__isChild || indent > 0) {
      baseClasses.push("orders-child-row");
    }
    return baseClasses.join(" ");
  }, []);

  const tableProps = useMemo(
    () => ({
      locale: { emptyText: t("table.noData") },
      expandable: {
        fixed: "left",
        expandIconColumnIndex: 0,
        columnWidth: 36,
      },
      rowClassName: getRowClassName,
    }),
    [getRowClassName, t],
  );

  return (
    <RequireRole anyOfRoles={requireRoles}>
      <CrudTable
        ref={tableRef}
        columns={columns}
        request={request}
        initialPageSize={10}
        initialFilters={{
          order_number: "",
          [skuFilterKey]: "",
          name: "",
          status: Array.isArray(initialFiltersProp?.status)
            ? initialFiltersProp.status
            : [],
          product_id: undefined,
          size_id: undefined,
          color_id: undefined,
          customer_id: undefined,
          order_date: undefined,
        }}
        toolbarLeft={
          <Space wrap size="middle">
            <Input
              allowClear
              prefix={<SearchOutlined className="text-ink-400" />}
              placeholder={t("filters.searchOrderNumber")}
              value={quickFilters.order_number}
              onChange={handleOrderNumberChange}
              style={{ minWidth: 180 }}
            />
            <Input
              allowClear
              prefix={<SearchOutlined className="text-ink-400" />}
              placeholder={t("filters.searchSku")}
              value={quickFilters.sku}
              onChange={handleSkuChange}
              style={{ minWidth: 160 }}
            />
            {enableStatusFilter && statusOptions.length ? (
              <Select
                mode="multiple"
                allowClear
                placeholder={t("filters.selectStatus")}
                options={statusOptions}
                value={quickFilters.status}
                onChange={handleStatusChange}
                style={{ minWidth: 220 }}
                maxTagCount="responsive"
                optionFilterProp="label"
              />
            ) : null}
            <RangePicker
              allowClear
              value={orderDateRangeValue}
              onChange={handleOrderDateChange}
              placeholder={[
                t("filters.orderDateRange"),
                t("filters.orderDateRange"),
              ]}
              style={{ minWidth: 260 }}
            />
            <Space>
              <Button
                type="primary"
                icon={<SearchOutlined />}
                onClick={handleToolbarSearch}
              >
                {tCommonActions("search")}
              </Button>
              <Button
                icon={<CloseCircleOutlined />}
                onClick={handleToolbarReset}
              >
                {tCommonActions("reset")}
              </Button>
            </Space>
          </Space>
        }
        toolbarRight={toolbarRight}
        onFiltersChange={handleFiltersSync}
        tableProps={tableProps}
      />
      {canEditProductionNotes && productionNoteOrder ? (
        <ProductionNoteModal
          order={productionNoteOrder}
          onCancel={() => setProductionNoteOrder(null)}
          onSaved={() => {
            setProductionNoteOrder(null);
            tableRef.current?.reload?.();
          }}
        />
      ) : null}
    </RequireRole>
  );
}
