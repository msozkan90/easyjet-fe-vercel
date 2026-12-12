"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Select,
  Tooltip,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import { FilePdfOutlined, ReloadOutlined, SwapOutlined } from "@ant-design/icons";
import RequireRole from "@/components/common/Access/RequireRole";
import ShippingRatesModal from "@/components/modals/ShippingRatesModal";
import AddressEditorModal from "@/components/modals/AddressEditorModal";
import { SelectFilterDropdown } from "@/components/common/table/CrudTable";
import { useCustomerFilterOptions } from "@/hooks/useCustomerFilterOptions";
import TextColumnFilter from "@/components/reports/TextColumnFilter";
import StatusTag from "@/components/ui/StatusTag";
import PageHeader from "@/components/ui/PageHeader";
import { useTranslations } from "@/i18n/use-translations";
import { OrdersAPI } from "@/utils/api";
import { formatAmount } from "@/utils/formatMoney";
import { formatMoney } from "@/utils/formatMoney";
import { normalizeListAndMeta } from "@/utils/normalizeListAndMeta";
import { hasRole } from "@/utils/rbac";
import { resolveTrackingUrl } from "@/utils/trackingUrl";
import dayjs from "dayjs";

const sources = {
  easyjet: "EasyJet",
  shipStationPartner: "ShipStation",
  shipStationCompany: "ShipStation",
  shipStationCustomer: "ShipStation",
};

function TrackingNumber({ row }) {
  const number = row.tracking_number;
  if (!number) return "—";
  const url = resolveTrackingUrl({
    trackingNumber: number,
    trackingUrl: row.tracking_url,
    carrier: row.carrier,
    service: row.service,
  });
  return (
    <Typography.Text copyable={{ text: number }}>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          {number}
        </a>
      ) : (
        number
      )}
    </Typography.Text>
  );
}

function RangeFilter({ selectedKeys, setSelectedKeys, confirm, date }) {
  const t = useTranslations("dashboard.labels");
  const actions = useTranslations("common.actions");
  const range = selectedKeys[0] ? JSON.parse(selectedKeys[0]) : [null, null];
  const update = (values) =>
    setSelectedKeys(
      values?.some((v) => v != null) ? [JSON.stringify(values)] : [],
    );
  return (
    <div className="p-3" onKeyDown={(event) => event.stopPropagation()}>
      {date ? (
        <DatePicker.RangePicker
          format="DD/MM/YYYY"
          value={
            range[0]
              ? [dayjs(range[0]), dayjs(range[1]).subtract(1, "day")]
              : null
          }
          onChange={(dates) => update(dateBounds(dates))}
        />
      ) : (
        <Space>
          {["min", "max"].map((key, index) => (
            <InputNumber
              key={key}
              placeholder={t(key)}
              aria-label={t(key)}
              value={range[index]}
              onPressEnter={() => confirm()}
              onChange={(value) =>
                update(index ? [range[0], value] : [value, range[1]])
              }
            />
          ))}
        </Space>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <Button
          size="small"
          onClick={() => {
            setSelectedKeys([]);
            confirm();
          }}
        >
          {actions("reset")}
        </Button>
        <Button size="small" type="primary" onClick={() => confirm()}>
          {actions("apply")}
        </Button>
      </div>
    </div>
  );
}

const dateBounds = (dates) => [
  dates?.[0].startOf("day").toISOString(),
  dates?.[1].add(1, "day").startOf("day").toISOString(),
];
const statuses = ["active", "voided", "inactive", "pending", "blocked"];
// Address fields the replacement modal edits, as the pending-orders address editor does.
const ADDRESS_FIELDS = [
  "bill_to_name",
  "ship_to_street1",
  "ship_to_street2",
  "ship_to_street3",
  "ship_to_city",
  "ship_to_state",
  "ship_to_postal_code",
  "ship_to_country",
];
const ADDRESS_PICK_FIELDS = {
  street1: "ship_to_street1",
  street2: "ship_to_street2",
  street3: "ship_to_street3",
  city: "ship_to_city",
  state: "ship_to_state",
  postalCode: "ship_to_postal_code",
  country: "ship_to_country",
};
const toNullableString = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value.trim() || null;
  return value;
};
// Company admins can void these labels by buying a replacement first.
const replaceableOrderStatuses = ["pdf", "completed", "shipped"];
const canReplace = (row) =>
  row.status === "active" &&
  replaceableOrderStatuses.includes(row.order?.order_status);

function PurchasedLabels({ company, initialKind, showTransfer }) {
  const actions = useTranslations("common.actions");
  const t = useTranslations("dashboard.labels");
  const orderStatusText = useTranslations("dashboard.orders.status.values");
  const { options: customers, loading: customersLoading } =
    useCustomerFilterOptions({
      enabled: company,
      includePartnerCustomers: true,
    });
  const [query, setQuery] = useState({
    kind: initialKind,
    page: 1,
    pageSize: 20,
  });
  const [result, setResult] = useState(null);
  const [replacing, setReplacing] = useState(null);
  const [replaceLoadingId, setReplaceLoadingId] = useState(null);
  const { message } = AntdApp.useApp();
  const tReplace = useTranslations("dashboard.labels.replace");
  const tOrders = useTranslations("dashboard.orders");
  const [addressForm] = Form.useForm();
  const [addressEditorOpen, setAddressEditorOpen] = useState(false);
  const [addressSaving, setAddressSaving] = useState(false);
  const loading = result?.query !== query;
  const replaceEnabled = company && query.kind === "standard";

  // The rate modal needs the order's address, package and the shipment's items.
  const openReplacement = async (row) => {
    setReplaceLoadingId(row.id);
    try {
      const response = await OrdersAPI.orderDetail(row.order.order_number);
      const order = response?.data;
      const items = (order?.items || []).filter(
        (item) =>
          item?.shipment_id === row.shipment_id && item?.status !== "cancel",
      );
      if (!order?.id || !items.length) throw new Error("Order not found");
      setReplacing({
        labelId: row.id,
        shipmentId: row.shipment_id,
        previousShippingAmount: Number(row.rate) || 0,
        order,
        items,
      });
    } catch (error) {
      message.error(error?.response?.data?.error?.message || tReplace("loadError"));
    } finally {
      setReplaceLoadingId(null);
    }
  };
  // Same record shape as the pending-orders modal: the order, and its items in the
  // label's shipment (each carrying the order, so an address edit reaches them all).
  const replacementRecord = useMemo(
    () => (replacing ? { order: replacing.order } : null),
    [replacing],
  );
  const replacementProps = useMemo(() => {
    if (!replacing) return undefined;
    const { labelId, order } = replacing;
    return {
      shipmentId: replacing.shipmentId,
      previousShippingAmount: replacing.previousShippingAmount,
      items: replacing.items.map((item) => ({ ...item, order })),
      onReplace: (payload) =>
        OrdersAPI.replacePurchasedLabel({
          ...payload,
          label_id: labelId,
          order_id: order.id,
        }),
    };
  }, [replacing]);

  const openAddressEditor = () => {
    const order = replacing?.order || {};
    addressForm.setFieldsValue(
      Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, order[field] || ""])),
    );
    setAddressEditorOpen(true);
  };
  const closeAddressEditor = () => {
    setAddressEditorOpen(false);
    addressForm.resetFields();
  };
  const selectAddress = (picked) => {
    if (!picked) return;
    const updates = Object.fromEntries(
      Object.entries(ADDRESS_PICK_FIELDS)
        .filter(([key]) => picked[key] !== undefined)
        .map(([key, field]) => [field, picked[key]]),
    );
    if (Object.keys(updates).length) addressForm.setFieldsValue(updates);
  };
  const saveAddress = async () => {
    if (!replacing) return;
    let values;
    try {
      values = await addressForm.validateFields();
    } catch {
      return;
    }
    const payload = Object.fromEntries(
      ADDRESS_FIELDS.map((field) => [field, toNullableString(values[field])]),
    );
    setAddressSaving(true);
    try {
      const response = await OrdersAPI.updateReplacementLabelAddress({
        ...payload,
        label_id: replacing.labelId,
        order_id: replacing.order.id,
      });
      const saved = response?.data || payload;
      setReplacing((prev) =>
        prev ? { ...prev, order: { ...prev.order, ...saved } } : prev,
      );
      message.success(tOrders("messages.addressUpdateSuccess"));
      closeAddressEditor();
    } catch (error) {
      message.error(
        error?.response?.data?.error?.message ||
          tOrders("messages.addressUpdateError"),
      );
    } finally {
      setAddressSaving(false);
    }
  };

  const changeFilters = (changes) =>
    setQuery((prev) => ({ ...prev, ...changes, page: 1 }));

  useEffect(() => {
    let cancelled = false;
    OrdersAPI.purchasedLabels(query)
      .then((response) => {
        if (!cancelled) setResult({ query, ...normalizeListAndMeta(response) });
      })
      .catch(() => {
        if (!cancelled) setResult({ query, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  const detailPath =
    query.kind === "transfer"
      ? "/dashboard/transfer-orders/orders/"
      : "/dashboard/order/detail/";
  const column = (key, values) => {
    const range =
      key === "amount"
        ? [query.min, query.max]
        : key === "date"
          ? [query.from, query.to]
          : null;
    const value = range
      ? range.some((v) => v != null)
        ? JSON.stringify(range)
        : null
      : query[key];
    return {
      key,
      sorter: true,
      sortOrder:
        (query.sort ?? "date") === key
          ? query.direction === "asc"
            ? "ascend"
            : "descend"
          : null,
      filteredValue: value ? [value] : null,
      ...(values
        ? {
            filterMultiple: false,
            filters: values.map((value) => ({ text: t(value), value })),
          }
        : {
            filterDropdown: (props) =>
              range ? (
                <RangeFilter {...props} date={key === "date"} />
              ) : (
                <TextColumnFilter
                  {...props}
                  placeholder={t(key)}
                  labels={{
                    reset: actions("reset"),
                    search: actions("search"),
                  }}
                />
              ),
          }),
    };
  };

  const multiColumn = (key, options, selected, loading = false) => ({
    ...column(key),
    filteredValue: selected?.length ? selected : null,
    filterDropdown: (props) => (
      <SelectFilterDropdown
        {...props}
        multiple
        width={300}
        loading={loading}
        placeholder={t(key)}
        options={options}
        labels={{
          apply: actions("apply"),
          reset: actions("reset"),
          close: actions("close"),
        }}
      />
    ),
  });

  const handleChange = (pagination, filters, sorter, { action }) => {
    const [from, to] = JSON.parse(filters.date?.[0] || "[]");
    const [min, max] = JSON.parse(filters.amount?.[0] || "[]");
    setQuery((prev) => ({
      ...prev,
      page:
        action === "paginate" && pagination.pageSize === prev.pageSize
          ? pagination.current
          : 1,
      pageSize: pagination.pageSize,
      sort: sorter.order ? sorter.columnKey : "date",
      direction: sorter.order === "ascend" ? "asc" : "desc",
      order: filters.order?.[0],
      orderStatus: filters.orderStatus?.length
        ? filters.orderStatus
        : undefined,
      customerIds: filters.customer?.length ? filters.customer : undefined,
      shipping: filters.shipping?.[0],
      tracking: filters.tracking?.[0],
      status: filters.status?.[0],
      file: filters.file?.[0],
      from,
      to,
      min: min ?? undefined,
      max: max ?? undefined,
    }));
  };

  const columns = [
    {
      ...column("order"),
      title: t("order"),
      dataIndex: ["order", "order_number"],
      render: (number) =>
        number ? (
          <Link href={detailPath + encodeURIComponent(number)}>{number}</Link>
        ) : (
          "—"
        ),
    },
    {
      ...multiColumn(
        "orderStatus",
        [
          "newOrder",
          ...(query.kind === "transfer"
            ? ["processing", "downloaded", "printed"]
            : [
                "readyForProduction",
                "processing",
                "pdf",
                "designFlaw",
                "completed",
              ]),
          "shipped",
          "waitingForDesign",
          "cancel",
          "refund",
          "remake",
        ].map((value) => ({ value, label: orderStatusText(value) })),
        query.orderStatus,
      ),
      title: t("orderStatus"),
      dataIndex: ["order", "order_status"],
      render: (status) =>
        status ? (
          <StatusTag status={status}>{orderStatusText(status)}</StatusTag>
        ) : (
          "—"
        ),
    },
    ...(company
      ? [
          {
            ...multiColumn(
              "customer",
              customers
                .filter((option) => option.type === "customer")
                .map(({ id, label }) => ({ value: id, label })),
              query.customerIds,
              customersLoading,
            ),
            title: t("customer"),
            dataIndex: ["order", "customer", "name"],
          },
        ]
      : []),
    {
      ...column("date"),
      // Clearing the sort would reapply the default newest-first order.
      sortDirections: ["ascend", "descend", "ascend"],
      title: t("date"),
      dataIndex: "created_at",
      render: (date) => dayjs(date).format("DD/MM/YYYY HH:mm"),
    },
    {
      title: t("shipping"),
      ...column("shipping"),
      render: (_, row) => (
        <div>
          <div>{row.carrier || sources[row.source]}</div>
          <Typography.Text type="secondary">
            {[row.carrier && sources[row.source], row.service]
              .filter(Boolean)
              .join(" · ")}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: t("tracking"),
      ...column("tracking"),
      render: (_, row) => <TrackingNumber row={row} />,
    },
    {
      ...column("amount"),
      title: t("amount"),
      dataIndex: "rate",
      align: "right",
      render: (rate, row) => formatMoney(rate, { currency: row.currency }),
    },
    {
      ...column("status", statuses),
      title: t("status"),
      dataIndex: "status",
      render: (status, row) => {
        const voidState = status === "inactive" && row.replacement_void_status;
        return (
          <Space size={4} wrap>
            <Tag
              color={
                status === "voided"
                  ? "red"
                  : status === "active"
                    ? "green"
                    : "default"
              }
            >
              {t(status)}
            </Tag>
            {voidState && voidState !== "voided" ? (
              <Tooltip title={tReplace(`voidStatusHelp.${voidState}`)}>
                <Tag color={voidState === "manual_review" ? "error" : "warning"}>
                  {tReplace(`voidStatus.${voidState}`)}
                </Tag>
              </Tooltip>
            ) : null}
          </Space>
        );
      },
    },
    {
      // Label file and, for company admins, the replacement action share one column.
      ...column("file", ["ready", "waiting", "unavailable"]),
      title: t("actionsColumn"),
      fixed: "right",
      width: replaceEnabled ? 140 : 112,
      align: "center",
      render: (_, row) => {
        const file =
          row.status === "active" && /^https?:\/\//i.test(row.label_url) ? (
            <Tooltip title={t("open")}>
              <Button
                aria-label={t("open")}
                icon={<FilePdfOutlined />}
                href={row.label_url}
                target="_blank"
                rel="noopener noreferrer"
              />
            </Tooltip>
          ) : row.label_pending ? (
            t("filePending")
          ) : (
            "—"
          );
        if (!replaceEnabled || !canReplace(row)) return file;
        return (
          <Space size={8}>
            {file}
            <Tooltip title={tReplace("action")}>
              <Button
                aria-label={tReplace("action")}
                icon={<SwapOutlined />}
                loading={replaceLoadingId === row.id}
                disabled={Boolean(replaceLoadingId)}
                onClick={() => void openReplacement(row)}
              />
            </Tooltip>
          </Space>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        extra={
          <Button
            loading={loading}
            icon={<ReloadOutlined />}
            onClick={() => setQuery({ ...query })}
          >
            {t("refresh")}
          </Button>
        }
      />
      <Card>
        {showTransfer && (
          <Tabs
            activeKey={query.kind}
            onChange={(kind) => changeFilters({ kind, orderStatus: undefined })}
            items={["standard", "transfer"].map((key) => ({
              key,
              label: t(key),
            }))}
          />
        )}
        <Space wrap className="mb-4">
          <Input.Search
            allowClear
            maxLength={150}
            style={{ width: 320, maxWidth: "75vw" }}
            placeholder={t("search")}
            onSearch={(value) => changeFilters({ search: value.trim() })}
          />
          <Select
            allowClear
            placeholder={t("status")}
            style={{ width: 165 }}
            value={query.status}
            options={statuses.map((value) => ({
              value,
              label: t(value),
            }))}
            onChange={(status) => changeFilters({ status })}
          />
          <DatePicker.RangePicker
            format="DD/MM/YYYY"
            style={{ maxWidth: "75vw" }}
            value={
              query.from
                ? [dayjs(query.from), dayjs(query.to).subtract(1, "day")]
                : null
            }
            onChange={(dates) => {
              const [from, to] = dateBounds(dates);
              changeFilters({ from, to });
            }}
          />
        </Space>
        {!loading && result.error ? (
          <Alert type="error" showIcon message={t("error")} />
        ) : (
          <Table
            rowKey="id"
            columns={columns}
            onChange={handleChange}
            loading={loading}
            scroll={{ x: replaceEnabled ? 1518 : 1490 }}
            dataSource={loading ? [] : result.list}
            locale={{ emptyText: t("empty") }}
            pagination={{
              current: query.page,
              pageSize: query.pageSize,
              total: result?.total || 0,
              showSizeChanger: true,
              showTotal: (count) => t("total", { count }),
            }}
          />
        )}
      </Card>
      {replaceEnabled ? (
        <ShippingRatesModal
          open={Boolean(replacing)}
          record={replacementRecord}
          replacement={replacementProps}
          formatAmount={formatAmount}
          onEditAddress={openAddressEditor}
          onClose={() => setReplacing(null)}
          onSendSuccess={() => {
            setReplacing(null);
            setQuery((prev) => ({ ...prev }));
          }}
        />
      ) : null}
      {replaceEnabled ? (
        <AddressEditorModal
          open={addressEditorOpen}
          loading={false}
          saving={addressSaving}
          onCancel={closeAddressEditor}
          onSave={saveAddress}
          editForm={addressForm}
          editingOrder={replacing?.order ?? null}
          onAddressSelect={selectAddress}
          orderDateLabel={
            replacing?.order?.order_date
              ? dayjs(replacing.order.order_date).format("YYYY-MM-DD HH:mm")
              : undefined
          }
          zIndex={1500}
        />
      ) : null}
    </>
  );
}

export default function LabelsPage() {
  const user = useSelector((state) => state.auth.user);
  const categories = (user?.user_categories || []).map((item) =>
    (item?.name || item || "").toString().trim().toLowerCase(),
  );
  const company = hasRole(user, "companyAdmin");
  const hasTransfer = categories.some((name) =>
    ["transfer", "transfers"].includes(name),
  );
  const transferOnly =
    hasTransfer &&
    !categories.some((name) =>
      ["print", "apparel", "engraving"].includes(name),
    );
  return (
    <RequireRole anyOfRoles={["companyAdmin", "customerAdmin"]}>
      <PurchasedLabels
        key={JSON.stringify([user?.id, hasTransfer, transferOnly])}
        company={company}
        showTransfer={hasTransfer}
        initialKind={transferOnly ? "transfer" : "standard"}
      />
    </RequireRole>
  );
}
