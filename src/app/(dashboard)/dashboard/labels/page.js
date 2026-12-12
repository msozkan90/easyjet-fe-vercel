"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import {
  Alert,
  Button,
  Card,
  DatePicker,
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
import { FilePdfOutlined, ReloadOutlined } from "@ant-design/icons";
import RequireRole from "@/components/common/Access/RequireRole";
import { SelectFilterDropdown } from "@/components/common/table/CrudTable";
import { useCustomerFilterOptions } from "@/hooks/useCustomerFilterOptions";
import TextColumnFilter from "@/components/reports/TextColumnFilter";
import StatusTag from "@/components/ui/StatusTag";
import PageHeader from "@/components/ui/PageHeader";
import { useTranslations } from "@/i18n/use-translations";
import { OrdersAPI } from "@/utils/api";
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
  const loading = result?.query !== query;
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
      render: (status) => (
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
      ),
    },
    {
      ...column("file", ["ready", "waiting", "unavailable"]),
      title: t("file"),
      fixed: "right",
      width: 112,
      align: "center",
      render: (_, row) =>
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
        ),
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
            scroll={{ x: 1490 }}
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
