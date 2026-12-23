"use client";

import { useCallback, useMemo } from "react";
import dayjs from "dayjs";
import { Card, Space, Statistic } from "antd";
import { useDispatch, useSelector } from "react-redux";
import RequireRole from "@/components/common/Access/RequireRole";
import { ENTITY_ADMIN_ROLES } from "@/utils/rbac";
import CrudTable from "@/components/common/table/CrudTable";
import { TransactionsAPI } from "@/utils/api";
import { normalizeListAndMeta } from "@/utils/normalizeListAndMeta";
import { makeListRequest } from "@/utils/listPayload";
import { refreshWalletBalance } from "@/utils/walletBalance";
import { useTranslations } from "@/i18n/use-translations";
import PageHeader from "@/components/ui/PageHeader";
import MoneyText from "@/components/ui/MoneyText";
import StatusTag from "@/components/ui/StatusTag";

export default function WalletTransactionsPage() {
  const t = useTranslations("dashboard.financial.transactions");
  const dispatch = useDispatch();
  const balance = useSelector((s) => s.balance.value);

  const currencyFormatter = useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
      }),
    []
  );

  const safeBalance = useMemo(() => {
    const numericBalance = Number(balance);
    return Number.isFinite(numericBalance) ? numericBalance : 0;
  }, [balance]);

  const listRequest = useMemo(
    () =>
      makeListRequest(
        TransactionsAPI.list,
        {
          defaultSort: [{ field: "created_at", direction: "desc" }],
        },
        normalizeListAndMeta
      ),
    []
  );

  const request = useCallback(
    async (ctx) => {
      const [result] = await Promise.all([
        listRequest(ctx),
        refreshWalletBalance(dispatch),
      ]);
      return result;
    },
    [dispatch, listRequest]
  );

  const columns = useMemo(
    () => [
      {
        title: t("columns.type"),
        dataIndex: "transaction_type",
        filter: {
          type: "select",
          placeholder: t("filters.type"),
          options: [
            { value: "topup", label: t("types.topup") },
            { value: "order", label: t("types.order") },
            { value: "shipment", label: t("types.shipment") },
            { value: "refund", label: t("types.refund") },
            { value: "balance_correction", label: t("types.balance_correction") },
          ],
        },
        render: (value, row) => {
          if (!value) return "-";
          if (value === "balance_correction" && row.label_shipment_number) {
            return t("types.weight_adjustment");
          }
          const label = t(`types.${value}`);
          return label === `types.${value}` ? value : label;
        },
      },
      {
        title: t("columns.direction"),
        dataIndex: "direction",
        width: 120,
        filter: {
          type: "select",
          placeholder: t("filters.direction"),
          options: [
            { value: "credit", label: t("directions.credit") },
            { value: "debit", label: t("directions.debit") },
          ],
        },
        render: (value) => {
          if (!value) return "-";
          const label = t(`directions.${value}`);
          const display = label === `directions.${value}` ? value : label;
          return (
            <StatusTag status={value}>{display}</StatusTag>
          );
        },
      },
      {
        title: t("columns.amount"),
        dataIndex: "amount",
        sorter: true,
        align: "right",
        render: (value) => <MoneyText value={value} />,
      },
      {
        title: t("columns.status"),
        dataIndex: "status",
        width: 140,
        filter: {
          type: "select",
          placeholder: t("filters.status"),
          options: [
            { value: "completed", label: t("statuses.completed") },
            { value: "pending", label: t("statuses.pending") },
            { value: "failed", label: t("statuses.failed") },
            { value: "canceled", label: t("statuses.canceled") },
          ],
        },
        render: (value) => {
          if (!value) return "-";
          const label = t(`statuses.${value}`);
          const display = label === `statuses.${value}` ? value : label;
          return <StatusTag status={value}>{display}</StatusTag>;
        },
      },
      {
        title: t("columns.orderNumber"),
        dataIndex: "order_number",
        render: (value, row) => {
          if (!value) return row.label_shipment_number || "-";
          const detailHref = `/dashboard/order/detail/${encodeURIComponent(value)}`;
          return (
            <a href={detailHref} target="_blank" rel="noreferrer">
              {value}
            </a>
          );
        },
      },
      {
        title: t("columns.createdAt"),
        dataIndex: "created_at",
        sorter: true,
        filter: {
          type: "dateRange",
          placeholder: t("filters.createdAt"),
        },
        render: (value) =>
          value ? dayjs(value).format("YYYY-MM-DD HH:mm") : "-",
      },
    ],
    [t]
  );

  return (
    <RequireRole anyOfRoles={ENTITY_ADMIN_ROLES}>
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <PageHeader title={t("title")} className="" />
        <Card>
          <Statistic
            title={t("currentBalance")}
            value={safeBalance}
            formatter={(value) =>
              currencyFormatter.format(Number(value || 0))
            }
          />
        </Card>
        <CrudTable rowKey="id" columns={columns} request={request} />
      </Space>
    </RequireRole>
  );
}
