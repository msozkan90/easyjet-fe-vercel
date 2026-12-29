"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import { useSelector } from "react-redux";
import { Alert, App as AntdApp, Button, Input, Tooltip } from "antd";
import {
  ApiOutlined,
  EyeOutlined,
  PrinterOutlined,
  StopOutlined,
  SyncOutlined,
  TagOutlined,
  UndoOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import CrudTable from "@/components/common/table/CrudTable";
import { apiError, formatWeight } from "@/components/label-shipments/labelShipment.helpers";
import usePrintShipmentLabel from "@/components/label-shipments/usePrintShipmentLabel";
import LabelRatesModal from "@/components/modals/LabelRatesModal";
import PageHeader from "@/components/ui/PageHeader";
import RowActions from "@/components/ui/RowActions";
import { EmptyState } from "@/components/ui/StateView";
import { customerSelection, useCustomerFilterOptions } from "@/hooks/useCustomerFilterOptions";
import { useTranslations } from "@/i18n/use-translations";
import { LabelOrdersAPI } from "@/utils/api";
import { isLabelServiceCustomer } from "@/utils/labelService";
import { normalizeListAndMeta } from "@/utils/normalizeListAndMeta";
import { hasRole } from "@/utils/rbac";
import LabelOrderDrawer from "./LabelOrderDrawer";
import LabelOrderStatusTag from "./LabelOrderStatusTag";
import {
  AWAITING_ORDER_STATUSES,
  canBuyLabel,
  canCancelOrder,
  canPrintLabel,
  canRestoreOrder,
  formatDimensions,
  LABEL_ORDER_STATUSES,
} from "./labelOrder.helpers";
import useLabelStore from "./useLabelStore";

const NO_WRAP = "whitespace-nowrap";
/** Long texts are cut in the table and wrap on phone cards; the full text is in the tooltip. */
const CUT = "md:truncate";
const TEXTS = {
  all: { title: "title", empty: "empty" },
  awaiting: { title: "awaitingTitle", empty: "emptyAwaiting" },
  cancelled: { title: "cancelledTitle", empty: "emptyCancelled" },
};

/** Store orders: customers see their own, the label company sees those of all its customers. */
export default function LabelOrdersView({ view = "all" }) {
  const awaiting = view === "awaiting";
  const cancelled = view === "cancelled";
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.labelOrders");
  const user = useSelector((state) => state.auth.user);
  const isCustomer = isLabelServiceCustomer(user);
  const { options: customerOptions } = useCustomerFilterOptions({ enabled: !isCustomer });
  const canOpenSettings = hasRole(user, "customerAdmin");
  const tableRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [buyingId, setBuyingId] = useState(null);
  const { printLabel, printingId } = usePrintShipmentLabel();
  const { store, pulling, pull } = useLabelStore({
    enabled: isCustomer,
    onPulled: (result) => {
      tableRef.current?.reload();
      if (!result) message.info(t("messages.pullTakesLong"));
      else if (!result.error) message.success(t("messages.pulled"));
    },
  });

  const request = useCallback(
    async ({ page, pageSize, filters }) => {
      const ordered = filters.order_date;
      const response = await LabelOrdersAPI.list({
        page,
        page_size: pageSize,
        ...(awaiting ? { awaiting: true } : {}),
        ...(cancelled
          ? { status: ["cancelled"] }
          : filters.status?.length
            ? { status: filters.status }
            : {}),
        ...customerSelection(filters.customer),
        ...(filters.search ? { search: filters.search } : {}),
        ...(ordered?.gte ? { order_from: ordered.gte } : {}),
        ...(ordered?.lte ? { order_to: ordered.lte } : {}),
      });
      return normalizeListAndMeta(response);
    },
    [awaiting, cancelled],
  );

  const onPull = async () => {
    try {
      await pull();
    } catch (error) {
      message.error(apiError(error).message || t("messages.pullFailed"));
    }
  };

  const setOrderCancelled = useCallback(
    async (order, value) => {
      try {
        await LabelOrdersAPI.setCancelled(order.id, value);
        message.success(t(value ? "messages.cancelled" : "messages.restored"));
      } catch (error) {
        message.error(apiError(error).message || t("messages.actionFailed"));
      } finally {
        tableRef.current?.reload();
      }
    },
    [message, t],
  );

  const columns = useMemo(
    () =>
      [
        {
          title: t("fields.number"),
          dataIndex: "order_number",
          render: (value, row) => (
            <Button
              type="link"
              className={`h-auto! p-0! ${NO_WRAP}`}
              onClick={() => setSelected(row)}
            >
              {value}
            </Button>
          ),
        },
        !isCustomer && {
          title: t("fields.customer"),
          dataIndex: "customer",
          filter: { type: "select", options: customerOptions },
          render: (customer) => <div className={`md:max-w-40 ${CUT}`}>{customer?.name || "-"}</div>,
        },
        {
          title: t("fields.orderDate"),
          dataIndex: "order_date",
          filter: { type: "dateRange" },
          render: (value) => (
            <span className={NO_WRAP}>
              {value ? dayjs(value).format("YYYY-MM-DD HH:mm") : "-"}
            </span>
          ),
        },
        {
          title: t("fields.recipient"),
          dataIndex: "ship_to_name",
          render: (value, row) => (
            <div className="md:max-w-50">
              <div className={CUT}>{value || row.ship_to_company || "-"}</div>
              <div className={`text-xs text-text-secondary ${CUT}`}>
                {[
                  row.ship_to_city,
                  [row.ship_to_state, row.ship_to_postal_code].filter(Boolean).join(" "),
                  row.ship_to_country === "US" ? null : row.ship_to_country,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </div>
            </div>
          ),
        },
        {
          title: t("fields.items"),
          dataIndex: "items",
          render: (items) => {
            const [first, ...rest] = items || [];
            if (!first) return "-";
            return (
              <div className="md:max-w-50">
                <div className={CUT}>
                  {first.quantity} × {first.name || first.sku || "-"}
                </div>
                {rest.length ? (
                  <div className="text-xs text-text-secondary">
                    {t("moreItems", { count: rest.length })}
                  </div>
                ) : null}
              </div>
            );
          },
        },
        {
          title: t("fields.package"),
          key: "package",
          render: (_, row) => (
            <div className={NO_WRAP}>
              <div>{row.weight_oz ? formatWeight(row.weight_oz) : "-"}</div>
              <div className="text-xs text-text-secondary">{formatDimensions(row)}</div>
            </div>
          ),
        },
        {
          title: t("fields.status"),
          dataIndex: "status",
          filter: cancelled
            ? undefined
            : {
                type: "multi",
                options: (awaiting ? AWAITING_ORDER_STATUSES : LABEL_ORDER_STATUSES).map(
                  (value) => ({ value, label: t(`status.${value}`) }),
                ),
              },
          render: (value, row) => (
            <span className={NO_WRAP}>
              <LabelOrderStatusTag status={value} />
              {value === "cancelled" ? (
                <span className="mt-1 block text-xs whitespace-normal text-text-secondary md:max-w-24">
                  {t(row.cancelled_at ? "cancelledHere" : "cancelledInStore")}
                </span>
              ) : null}
              {row.warnings.length ? (
                <Tooltip title={row.warnings.map((key) => t(`warnings.${key}`)).join(" ")}>
                  <WarningOutlined
                    className="ml-1 text-warning!"
                    aria-label={row.warnings.map((key) => t(`warnings.${key}`)).join(" ")}
                  />
                </Tooltip>
              ) : null}
            </span>
          ),
        },
        {
          title: t("fields.actions"),
          key: "actions",
          align: "right",
          render: (_, row) => (
            <RowActions
              actions={[
                isCustomer &&
                  canBuyLabel(row) && {
                    key: "buy",
                    icon: <TagOutlined />,
                    label: t("actions.buyLabel"),
                    primary: true,
                    onClick: () => setBuyingId(row.id),
                  },
                canPrintLabel(row) && {
                  key: "print",
                  icon: <PrinterOutlined />,
                  label: t("actions.print"),
                  loading: printingId === row.shipment.id,
                  onClick: () => printLabel(row.shipment),
                },
                {
                  key: "detail",
                  icon: <EyeOutlined />,
                  label: t("actions.detail"),
                  onClick: () => setSelected(row),
                },
                isCustomer &&
                  canRestoreOrder(row) && {
                    key: "restore",
                    icon: <UndoOutlined />,
                    label: t("actions.restore"),
                    onClick: () => setOrderCancelled(row, false),
                  },
              ]}
              menuItems={[
                isCustomer &&
                  canCancelOrder(row) && {
                    key: "cancel",
                    icon: <StopOutlined />,
                    label: t("actions.cancel"),
                    danger: true,
                    confirm: {
                      title: t("confirm.cancelTitle", { number: row.order_number }),
                      description: t("confirm.cancelDescription"),
                      okText: t("actions.cancel"),
                      cancelText: t("confirm.back"),
                    },
                    onClick: () => setOrderCancelled(row, true),
                  },
              ]}
            />
          ),
        },
      ].filter(Boolean),
    [awaiting, cancelled, customerOptions, isCustomer, printLabel, printingId, setOrderCancelled, t],
  );

  const noStore = isCustomer && store && !store.store;
  const linkedStore = isCustomer ? store?.store : null;
  const storeName = linkedStore ? linkedStore.name || linkedStore.id : null;
  const searchLabel = t(isCustomer ? "searchPlaceholder" : "companySearchPlaceholder");

  return (
    <div>
      <PageHeader
        title={t(TEXTS[view].title)}
        description={
          linkedStore
            ? store.synced_at
              ? t("storeSynced", {
                  store: storeName,
                  date: dayjs(store.synced_at).format("YYYY-MM-DD HH:mm"),
                })
              : t("storeNotSynced", { store: storeName })
            : t(isCustomer ? "description" : "companyDescription")
        }
        extra={
          linkedStore ? (
            <Button type="primary" icon={<SyncOutlined />} loading={pulling} onClick={onPull}>
              {t("actions.pull")}
            </Button>
          ) : null
        }
      />
      {linkedStore && store.error ? (
        <Alert
          className="mb-4!"
          type="warning"
          showIcon
          message={t(`errors.${store.error}`)}
          description={
            store.error === "STORE_UNREACHABLE"
              ? null
              : t(linkedStore.assigned_by_company ? "errors.askCompany" : "errors.checkSettings")
          }
        />
      ) : null}
      {noStore ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState
            icon={<ApiOutlined />}
            title={t("noStore.title")}
            description={t(canOpenSettings ? "noStore.description" : "noStore.askAdmin")}
            action={
              canOpenSettings ? (
                <Link href="/dashboard/settings">
                  <Button type="primary">{t("noStore.action")}</Button>
                </Link>
              ) : null
            }
          />
        </div>
      ) : (
        <CrudTable
          ref={tableRef}
          columns={columns}
          request={request}
          initialPageSize={20}
          tableProps={{ locale: { emptyText: t(TEXTS[view].empty) } }}
          toolbarLeft={
            <Input.Search
              allowClear
              style={{ maxWidth: 360 }}
              placeholder={searchLabel}
              aria-label={searchLabel}
              onSearch={(value) => {
                tableRef.current?.setFilters({ search: value.trim() });
                tableRef.current?.setPage(1);
              }}
            />
          }
        />
      )}
      <LabelOrderDrawer
        order={selected}
        canManage={isCustomer}
        onBuy={(order) => {
          setSelected(null);
          setBuyingId(order.id);
        }}
        onChange={(order) => {
          setSelected(order);
          tableRef.current?.reload();
        }}
        onClose={() => setSelected(null)}
      />
      {isCustomer ? (
        <LabelRatesModal
          orderId={buyingId}
          onClose={(changed) => {
            setBuyingId(null);
            if (changed) tableRef.current?.reload();
          }}
        />
      ) : null}
    </div>
  );
}
