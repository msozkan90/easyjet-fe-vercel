"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { App as AntdApp, Button, DatePicker, Input, Select, Space, Tooltip } from "antd";
import { FileSearchOutlined, SearchOutlined, CloseCircleOutlined } from "@ant-design/icons";
import moment from "moment";
import dayjs from "dayjs";
import CrudTable from "@/components/common/table/CrudTable";
import RequireRole from "@/components/common/Access/RequireRole";
import { useTranslations } from "@/i18n/use-translations";
import { RefundRemakeRequestsAPI } from "@/utils/api";
import {
  buildRefundRemakeListPayload,
  normalizeRefundRemakeListResponse,
} from "@/utils/refundRemakeRequests";
import StatusTag from "@/components/ui/StatusTag";

const createDefaultFilters = () => ({
  order_id: "",
  request_type: undefined,
  status: undefined,
  responsible_entity: undefined,
  created_at: undefined,
});

const isSameRange = (a, b) => (a?.gte || null) === (b?.gte || null) && (a?.lte || null) === (b?.lte || null);

const EMPTY_FIXED_FILTERS = Object.freeze({});

const cleanFilters = (filters = {}) =>
  Object.fromEntries(
    Object.entries(filters).filter(([, value]) => {
      if (value === undefined || value === null) return false;
      if (typeof value === "string" && value.trim() === "") return false;
      return true;
    })
  );

export default function RefundRemakeRequestsListPage({
  requireRoles = ["customerAdmin"],
  fixedFilters = EMPTY_FIXED_FILTERS,
  basePath = "/dashboard/orders/refund-remake",
  hideStatusFilter = false,
  listApi = RefundRemakeRequestsAPI,
  orderFilterKey = "order_id",
  orderResponseKey = "order",
  showResponsibleEntityColumn = false,
  showResponsibleEntityFilter = false,
  showCreatedAtFilter = false,
}) {
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.refundRemake");
  const tCommon = useTranslations("common.actions");
  const tableRef = useRef(null);
  const [quickFilters, setQuickFilters] = useState({
    ...createDefaultFilters(),
    ...fixedFilters,
  });

  const request = useCallback(
    async ({ page, pageSize, sort, filters }) => {
      try {
        const mergedFilters = { ...(filters || {}), ...(fixedFilters || {}) };
        const payload = buildRefundRemakeListPayload({
          page,
          pageSize,
          sort,
          filters: mergedFilters,
          orderFilterKey,
        });
        const response = await listApi.list(payload);
        return normalizeRefundRemakeListResponse(response);
      } catch (error) {
        message.error(
          error?.response?.data?.error?.message || t("messages.listLoadError")
        );
        return { list: [], total: 0 };
      }
    },
    [fixedFilters, listApi, message, orderFilterKey, t]
  );

  const requestTypeOptions = useMemo(
    () => [
      { value: "refund", label: t("requestType.refund") },
      { value: "remake", label: t("requestType.remake") },
    ],
    [t]
  );

  const statusOptions = useMemo(
    () => [
      { value: "pending", label: t("status.pending") },
      { value: "approved", label: t("status.approved") },
      { value: "canceled", label: t("status.canceled") },
    ],
    [t]
  );

  const responsibleEntityOptions = useMemo(
    () => [
      { value: "company", label: t("responsibleEntityType.company") },
      { value: "customer", label: t("responsibleEntityType.customer") },
    ],
    [t]
  );

  const createdAtRangeValue = useMemo(() => {
    const range = quickFilters.created_at;
    if (range?.gte && range?.lte) return [dayjs(range.gte), dayjs(range.lte)];
    return null;
  }, [quickFilters.created_at]);

  const handleCreatedAtChange = useCallback((range) => {
    const next =
      range && range[0] && range[1]
        ? {
            gte: range[0].startOf("day").toISOString(),
            lte: range[1].endOf("day").toISOString(),
          }
        : undefined;
    setQuickFilters((prev) => ({ ...prev, created_at: next }));
  }, []);

  const handleSearch = useCallback(() => {
    const nextFilters = cleanFilters({ ...quickFilters, ...fixedFilters });
    tableRef.current?.setFilters?.({
      [orderFilterKey]: nextFilters[orderFilterKey] || nextFilters.order_id || "",
      request_type: nextFilters.request_type,
      status: nextFilters.status,
      responsible_entity: nextFilters.responsible_entity,
      created_at: nextFilters.created_at,
    });
    tableRef.current?.setPage?.(1);
  }, [fixedFilters, orderFilterKey, quickFilters]);

  const handleReset = useCallback(() => {
    const next = { ...createDefaultFilters(), ...fixedFilters };
    setQuickFilters(next);
    tableRef.current?.setFilters?.({
      [orderFilterKey]: next[orderFilterKey] || next.order_id || "",
      request_type: next.request_type,
      status: next.status,
      responsible_entity: next.responsible_entity,
      created_at: next.created_at,
    });
    tableRef.current?.setPage?.(1);
  }, [fixedFilters, orderFilterKey]);

  const handleFiltersSync = useCallback((filters = {}) => {
    setQuickFilters((prev) => {
      const next = {
        order_id:
          filters?.[orderFilterKey] ??
          filters?.order_id ??
          fixedFilters?.[orderFilterKey] ??
          fixedFilters?.order_id ??
          "",
        request_type: filters?.request_type ?? fixedFilters?.request_type,
        status: filters?.status ?? fixedFilters?.status,
        responsible_entity:
          filters?.responsible_entity ?? fixedFilters?.responsible_entity,
        created_at: filters?.created_at ?? fixedFilters?.created_at,
      };
      if (
        prev.order_id === next.order_id &&
        prev.request_type === next.request_type &&
        prev.status === next.status &&
        prev.responsible_entity === next.responsible_entity &&
        isSameRange(prev.created_at, next.created_at)
      ) {
        return prev;
      }
      return next;
    });
  }, [fixedFilters, orderFilterKey]);

  const columns = useMemo(() => {
    const baseColumns = [
      {
        title: t("columns.requestType"),
        dataIndex: "request_type",
        sorter: true,
        filter: {
          type: "select",
          options: requestTypeOptions,
          placeholder: t("filters.requestType"),
        },
        render: (value) =>
          value === "remake" ? t("requestType.remake") : t("requestType.refund"),
      },
      {
        title: t("columns.status"),
        dataIndex: "status",
        sorter: true,
        filter: {
          type: "select",
          options: statusOptions,
          placeholder: t("filters.status"),
        },
        render: (value) => (
          <StatusTag status={value}>
            {t(`status.${value || "pending"}`)}
          </StatusTag>
        ),
      },
      {
        title: t("columns.order"),
        dataIndex: orderFilterKey,
        filter: { type: "text", placeholder: t("filters.orderId") },
        render: (_, record) =>
          record?.[orderResponseKey]?.order_number ||
          record?.transfer_order?.order_number ||
          record?.order?.order_number ||
          record?.[orderFilterKey] ||
          record?.order_id ||
          "-",
      },
      {
        title: t("columns.createdAt"),
        dataIndex: "created_at",
        sorter: true,
        ...(showCreatedAtFilter
          ? {
              filter: {
                type: "dateRange",
                placeholder: t("filters.createdAtRange"),
              },
            }
          : {}),
        render: (value) => (value ? moment(value).format("LLL") : "-"),
      },
      {
        title: t("columns.updatedAt"),
        dataIndex: "updated_at",
        sorter: true,
        render: (value) => (value ? moment(value).format("LLL") : "-"),
      },
      {
        title: t("columns.actions"),
        key: "actions",
        width: 100,
        fixed: "right",
        render: (_, record) => {
          const id = record?.id;
          if (!id) return "-";
          return (
            <Tooltip title={t("actions.viewDetail")}>
              <Button icon={<FileSearchOutlined />} href={`${basePath}/${id}`} />
            </Tooltip>
          );
        },
      },
    ];

    if (showResponsibleEntityColumn) {
      baseColumns.splice(3, 0, {
        title: t("columns.responsibleEntity"),
        // Keyed by the filter name so the header filter maps to `responsible_entity`.
        key: "responsible_entity",
        ...(showResponsibleEntityFilter
          ? {
              filter: {
                type: "select",
                options: responsibleEntityOptions,
                placeholder: t("filters.responsibleEntity"),
              },
            }
          : {}),
        render: (_, record) => record?.responsible_entity_name || "-",
      });
    }

    return baseColumns;
  }, [
    basePath,
    orderFilterKey,
    orderResponseKey,
    requestTypeOptions,
    responsibleEntityOptions,
    showCreatedAtFilter,
    showResponsibleEntityColumn,
    showResponsibleEntityFilter,
    statusOptions,
    t,
  ]);

  return (
    <RequireRole anyOfRoles={requireRoles}>
      <CrudTable
        ref={tableRef}
        columns={columns}
        request={request}
        initialPageSize={10}
        initialSort={{ orderBy: "created_at", orderDir: "desc" }}
        initialFilters={{ ...createDefaultFilters(), ...fixedFilters }}
        onFiltersChange={handleFiltersSync}
        toolbarLeft={
          <Space wrap>
            <Input
              allowClear
              placeholder={t("filters.orderId")}
              value={quickFilters.order_id}
              style={{ minWidth: 220 }}
              onChange={(event) =>
                setQuickFilters((prev) => ({
                  ...prev,
                  order_id: event?.target?.value || "",
                }))
              }
            />
            <Select
              allowClear
              placeholder={t("filters.requestType")}
              options={requestTypeOptions}
              value={quickFilters.request_type}
              style={{ minWidth: 180 }}
              onChange={(value) =>
                setQuickFilters((prev) => ({ ...prev, request_type: value }))
              }
            />
            {!hideStatusFilter ? (
              <Select
                allowClear
                placeholder={t("filters.status")}
                options={statusOptions}
                value={quickFilters.status}
                style={{ minWidth: 180 }}
                onChange={(value) =>
                  setQuickFilters((prev) => ({ ...prev, status: value }))
                }
              />
            ) : null}
            {showResponsibleEntityFilter ? (
              <Select
                allowClear
                placeholder={t("filters.responsibleEntity")}
                options={responsibleEntityOptions}
                value={quickFilters.responsible_entity}
                style={{ minWidth: 180 }}
                onChange={(value) =>
                  setQuickFilters((prev) => ({ ...prev, responsible_entity: value }))
                }
              />
            ) : null}
            {showCreatedAtFilter ? (
              <DatePicker.RangePicker
                allowClear
                value={createdAtRangeValue}
                onChange={handleCreatedAtChange}
                placeholder={[
                  t("filters.createdAtRange"),
                  t("filters.createdAtRange"),
                ]}
                style={{ minWidth: 260 }}
              />
            ) : null}
            <Space>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
                {tCommon("search")}
              </Button>
              <Button danger icon={<CloseCircleOutlined />} onClick={handleReset}>
                {tCommon("reset")}
              </Button>
            </Space>
          </Space>
        }
      />
    </RequireRole>
  );
}
