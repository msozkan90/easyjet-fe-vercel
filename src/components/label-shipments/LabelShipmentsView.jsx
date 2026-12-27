"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import { useDispatch, useSelector } from "react-redux";
import { App as AntdApp, Button, Checkbox, Input } from "antd";
import {
  CheckOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  PrinterOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  SyncOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import CrudTable from "@/components/common/table/CrudTable";
import LabelRatesModal from "@/components/modals/LabelRatesModal";
import PageHeader from "@/components/ui/PageHeader";
import RowActions from "@/components/ui/RowActions";
import { useTranslations } from "@/i18n/use-translations";
import { LabelShipmentsAPI } from "@/utils/api";
import { formatMoney } from "@/utils/formatMoney";
import { isLabelServiceCustomer } from "@/utils/labelService";
import { normalizeListAndMeta } from "@/utils/normalizeListAndMeta";
import { hasRole, isEntityAdmin } from "@/utils/rbac";
import { refreshWalletBalance } from "@/utils/walletBalance";
import LabelShipmentDrawer, { TrackingNumber } from "./LabelShipmentDrawer";
import LabelShipmentStatusTag from "./LabelShipmentStatusTag";
import {
  apiError,
  canUndoShipped,
  canVoid,
  LABEL_SHIPMENT_STATUSES,
  responseData,
} from "./labelShipment.helpers";
import ResolveReviewModal from "./ResolveReviewModal";
import WeightAdjustmentModal from "./WeightAdjustmentModal";
import usePrintShipmentLabel from "./usePrintShipmentLabel";

const NEW_SHIPMENT_PATH = "/dashboard/label-shipments/new";
/** The most the API takes in one request. */
const SHIP_BATCH = 100;

/** One list for everybody: customers manage their shipments, admins only look at them. */
export default function LabelShipmentsView({ initialStatus }) {
  const { message, modal } = AntdApp.useApp();
  const t = useTranslations("dashboard.labelShipments");
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const canManage = isLabelServiceCustomer(user);
  const showCustomer = !canManage;
  const tableRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [resolving, setResolving] = useState(null);
  const [buyingOrderId, setBuyingOrderId] = useState(null);
  const [adjusting, setAdjusting] = useState(null);
  const isSystemAdmin = hasRole(user, "systemAdmin");
  const [busyId, setBusyId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [shipping, setShipping] = useState(false);
  const { printLabel, printingId } = usePrintShipmentLabel();

  const request = useCallback(async ({ page, pageSize, filters }) => {
    const created = filters.created_at;
    const response = await LabelShipmentsAPI.list({
      page,
      page_size: pageSize,
      ...(filters.status?.length ? { status: filters.status } : {}),
      ...(filters.search ? { search: filters.search } : {}),
      ...(filters.store_update ? { store_update: filters.store_update } : {}),
      ...(created?.gte ? { created_from: created.gte } : {}),
      ...(created?.lte ? { created_to: created.lte } : {}),
    });
    return normalizeListAndMeta(response);
  }, []);

  const run = useCallback(
    async (shipment, action, successKey) => {
      setBusyId(shipment.id);
      try {
        const updated = responseData(await action());
        if (successKey !== "voidRequested") message.success(t(`messages.${successKey}`));
        // The carrier may refund at once, much later or not at all.
        else if (updated?.status === "voided") message.success(t("messages.voided"));
        else if (["label_ready", "shipped"].includes(updated?.status)) message.error(t("messages.voidRejected"));
        else message.info(t("messages.voidRequested"));
        if (isEntityAdmin(user)) refreshWalletBalance(dispatch);
      } catch (error) {
        const { code, message: reason } = apiError(error);
        message.error(
          code === "LABEL_STORE_UPDATED"
            ? t("errors.LABEL_STORE_UPDATED")
            : reason || t("messages.actionFailed"),
        );
      } finally {
        setBusyId(null);
        setSelected(null);
        tableRef.current?.reload();
      }
    },
    [dispatch, message, t, user],
  );

  const shipSelected = useCallback(async () => {
    setShipping(true);
    let shipped = 0;
    let skipped = 0;
    try {
      for (let start = 0; start < selectedIds.length; start += SHIP_BATCH) {
        const result = responseData(
          await LabelShipmentsAPI.setManyShipped(selectedIds.slice(start, start + SHIP_BATCH)),
        );
        shipped += result.shipped;
        skipped += result.skipped;
      }
      if (skipped) message.warning(t("messages.manyShippedSkipped", { shipped, skipped }));
      else message.success(t("messages.manyShipped", { count: shipped }));
      setSelectedIds([]);
    } catch (error) {
      message.error(apiError(error).message || t("messages.actionFailed"));
    } finally {
      setShipping(false);
      tableRef.current?.reload();
    }
  }, [message, selectedIds, t]);

  const rowActions = useCallback(
    (row) => {
      const loading = busyId === row.id;
      const detail = {
        key: "detail",
        icon: <EyeOutlined />,
        label: t("actions.detail"),
        onClick: () => setSelected(row),
      };
      const print = row.label_url &&
        ["label_ready", "shipped"].includes(row.status) && {
          key: "print",
          icon: <PrinterOutlined />,
          label: t("actions.print"),
          primary: row.status === "label_ready",
          loading: printingId === row.id,
          onClick: () => printLabel(row),
        };
      if (!canManage) {
        const adjustable = ["label_ready", "shipped", "void_pending"].includes(row.status);
        return {
          actions: [
            isSystemAdmin &&
              row.status === "review" && {
                key: "resolve",
                icon: <SafetyCertificateOutlined />,
                label: t("actions.resolve"),
                primary: true,
                onClick: () => setResolving(row),
              },
            detail,
          ],
          menuItems: [
            print && { ...print, primary: undefined, loading: undefined },
            isSystemAdmin &&
              adjustable && {
                key: "adjust",
                icon: <EditOutlined />,
                label: t("actions.adjust"),
                onClick: () => setAdjusting(row),
              },
          ],
        };
      }
      if (row.status === "draft") {
        return {
          actions: [
            {
              key: "continue",
              icon: <EditOutlined />,
              label: t("actions.continue"),
              ...(row.order
                ? { onClick: () => setBuyingOrderId(row.order.id) }
                : { href: `${NEW_SHIPMENT_PATH}?id=${row.id}` }),
            },
          ],
          menuItems: [
            detail,
            {
              key: "delete",
              icon: <DeleteOutlined />,
              label: t("actions.delete"),
              danger: true,
              confirm: {
                title: t("confirm.deleteTitle"),
                okText: t("actions.delete"),
                cancelText: t("confirm.cancel"),
              },
              onClick: () => run(row, () => LabelShipmentsAPI.remove(row.id), "deleted"),
            },
          ],
        };
      }
      const failedStore = row.status === "shipped" && row.store_update?.status === "failed";
      return {
        actions: [
          print,
          row.status === "label_ready" && {
            key: "ship",
            icon: <CheckOutlined />,
            label: t("actions.markShipped"),
            loading,
            onClick: () =>
              run(
                row,
                () => LabelShipmentsAPI.setShipped(row.id, true),
                row.order ? "shippedOrder" : "shipped",
              ),
          },
          failedStore && {
            key: "store",
            icon: <SyncOutlined />,
            label: t("actions.retryStore"),
            loading,
            onClick: () =>
              run(row, () => LabelShipmentsAPI.setShipped(row.id, true), "storeRetried"),
          },
          !["label_ready", "shipped"].includes(row.status) && detail,
        ],
        menuItems: [
          ["label_ready", "shipped"].includes(row.status) && detail,
          canUndoShipped(row) && {
            key: "unship",
            icon: <UndoOutlined />,
            label: t("actions.undoShipped"),
            onClick: () => run(row, () => LabelShipmentsAPI.setShipped(row.id, false), "unshipped"),
          },
          canVoid(row) && {
            key: "void",
            icon: <StopOutlined />,
            label: t("actions.void"),
            danger: true,
            confirm: {
              title: t("confirm.voidTitle", { number: row.number }),
              description: t(
                row.status === "shipped"
                  ? "confirm.voidShippedDescription"
                  : row.order
                    ? "confirm.voidOrderDescription"
                    : "confirm.voidDescription",
              ),
              okText: t("actions.void"),
              cancelText: t("confirm.cancel"),
            },
            onClick: () => run(row, () => LabelShipmentsAPI.void(row.id), "voidRequested"),
          },
        ],
      };
    },
    [busyId, canManage, isSystemAdmin, printLabel, printingId, run, t],
  );

  const columns = useMemo(
    () =>
      [
        {
          title: t("fields.number"),
          dataIndex: "number",
          render: (value, row) => (
            <div className="md:max-w-40">
              <Button type="link" className="h-auto! p-0!" onClick={() => setSelected(row)}>
                {value}
              </Button>
              {row.reference ? (
                <div className="text-xs text-text-secondary md:truncate">{row.reference}</div>
              ) : null}
            </div>
          ),
        },
        showCustomer && {
          title: t("fields.customer"),
          dataIndex: ["customer", "name"],
          key: "customer",
          render: (value) => <div className="md:max-w-40 md:truncate">{value || "-"}</div>,
        },
        {
          title: t("fields.status"),
          dataIndex: "status",
          filter: {
            type: "multi",
            options: LABEL_SHIPMENT_STATUSES.map((value) => ({
              value,
              label: t(`status.${value}`),
            })),
          },
          render: (value, row) => (
            <div>
              <LabelShipmentStatusTag status={value} />
              {value === "shipped" && row.store_update ? (
                <div
                  className={`mt-1 text-xs whitespace-nowrap ${
                    row.store_update.status === "failed" ? "text-danger" : "text-text-secondary"
                  }`}
                >
                  {t(`storeUpdate.${row.store_update.status}`)}
                </div>
              ) : null}
            </div>
          ),
        },
        {
          title: t("fields.recipient"),
          dataIndex: "ship_to_name",
          render: (value, row) => (
            <div className="md:max-w-50">
              <div className="md:truncate">{value}</div>
              <div className="text-xs text-text-secondary md:truncate">
                {row.ship_to_city}, {row.ship_to_state} {row.ship_to_postal_code}
              </div>
            </div>
          ),
        },
        {
          title: t("fields.service"),
          dataIndex: "service_name",
          render: (value, row) => (
            <div className="whitespace-nowrap md:max-w-60">
              <div className="md:truncate">{value || "-"}</div>
              {row.tracking_number ? (
                <div className="text-xs">
                  <TrackingNumber shipment={row} />
                </div>
              ) : null}
            </div>
          ),
        },
        {
          title: t("fields.price"),
          dataIndex: "price",
          align: "right",
          render: (value) => <span className="ej-mono">{formatMoney(value)}</span>,
        },
        {
          title: t("fields.createdAt"),
          dataIndex: "created_at",
          filter: { type: "dateRange" },
          render: (value) => (
            <span className="whitespace-nowrap">{dayjs(value).format("YYYY-MM-DD HH:mm")}</span>
          ),
        },
        {
          title: t("fields.actions"),
          key: "actions",
          align: "right",
          render: (_, row) => <RowActions {...rowActions(row)} />,
        },
      ].filter(Boolean),
    [rowActions, showCustomer, t],
  );

  return (
    <div>
      <PageHeader
        title={t("title")}
        description={t(canManage ? "description" : "adminDescription")}
        extra={
          canManage ? (
            <Link href={NEW_SHIPMENT_PATH}>
              <Button type="primary" icon={<PlusOutlined />}>
                {t("actions.new")}
              </Button>
            </Link>
          ) : null
        }
      />
      <CrudTable
        ref={tableRef}
        columns={columns}
        request={request}
        initialPageSize={20}
        initialFilters={initialStatus ? { status: [initialStatus] } : {}}
        tableProps={
          canManage
            ? {
                rowSelection: {
                  selectedRowKeys: selectedIds,
                  preserveSelectedRowKeys: true,
                  onChange: setSelectedIds,
                  getCheckboxProps: (row) => ({ disabled: row.status !== "label_ready" }),
                },
              }
            : {}
        }
        toolbarRight={
          selectedIds.length ? (
            <Button
              type="primary"
              icon={<CheckOutlined />}
              loading={shipping}
              onClick={() =>
                modal.confirm({
                  title: t("confirm.shipManyTitle", { count: selectedIds.length }),
                  content: t("confirm.shipManyDescription"),
                  okText: t("actions.markShipped"),
                  cancelText: t("confirm.back"),
                  onOk: shipSelected,
                })
              }
            >
              {t("actions.shipSelected", { count: selectedIds.length })}
            </Button>
          ) : null
        }
        toolbarLeft={
          <>
            <Input.Search
              allowClear
              style={{ maxWidth: 360 }}
              placeholder={t(showCustomer ? "adminSearchPlaceholder" : "searchPlaceholder")}
              aria-label={t(showCustomer ? "adminSearchPlaceholder" : "searchPlaceholder")}
              onSearch={(value) => {
                tableRef.current?.setFilters({ search: value.trim() });
                tableRef.current?.setPage(1);
              }}
            />
            <Checkbox
              onChange={(event) => {
                tableRef.current?.setFilters({
                  store_update: event.target.checked ? ["failed"] : undefined,
                });
                tableRef.current?.setPage(1);
              }}
            >
              {t("storeUpdate.onlyFailed")}
            </Checkbox>
          </>
        }
      />
      <LabelShipmentDrawer shipment={selected} onClose={() => setSelected(null)} />
      {canManage ? (
        <LabelRatesModal
          orderId={buyingOrderId}
          onClose={(changed) => {
            setBuyingOrderId(null);
            if (changed) tableRef.current?.reload();
          }}
        />
      ) : null}
      {isSystemAdmin ? (
        <>
          <ResolveReviewModal
            shipment={resolving}
            onClose={() => setResolving(null)}
            onDone={() => {
              setResolving(null);
              tableRef.current?.reload();
            }}
          />
          <WeightAdjustmentModal
            shipment={adjusting}
            onClose={() => setAdjusting(null)}
            onDone={() => {
              setAdjusting(null);
              tableRef.current?.reload();
            }}
          />
        </>
      ) : null}
    </div>
  );
}
