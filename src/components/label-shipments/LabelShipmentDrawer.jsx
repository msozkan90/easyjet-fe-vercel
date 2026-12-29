"use client";

import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { Alert, Descriptions, Drawer, Space, Table, Typography } from "antd";
import { useTranslations } from "@/i18n/use-translations";
import { LabelShipmentsAPI } from "@/utils/api";
import { formatMoney } from "@/utils/formatMoney";
import { resolveTrackingUrl } from "@/utils/trackingUrl";
import LabelShipmentStatusTag from "./LabelShipmentStatusTag";
import { addressLines, formatWeight, providerName, responseData } from "./labelShipment.helpers";

const date = (value) => (value ? dayjs(value).format("YYYY-MM-DD HH:mm") : null);

export function TrackingNumber({ shipment }) {
  if (!shipment.tracking_number) return "-";
  const url = resolveTrackingUrl({
    trackingNumber: shipment.tracking_number,
    carrier: shipment.carrier,
    service: shipment.service_name,
  });
  const text = (
    <Typography.Text copyable={{ text: shipment.tracking_number }} className="ej-mono">
      {shipment.tracking_number}
    </Typography.Text>
  );
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {text}
    </a>
  ) : (
    text
  );
}

function Adjustments({ rows, internal }) {
  const t = useTranslations("dashboard.labelShipments");
  return (
    <Table
      size="small"
      rowKey="id"
      title={() => <span className="font-semibold">{t("adjust.listTitle")}</span>}
      dataSource={rows}
      pagination={false}
      scroll={{ x: "max-content" }}
      columns={[
        { title: t("adjust.date"), dataIndex: "created_at", render: date },
        { title: t("adjust.declared"), dataIndex: "declared_weight_oz", render: formatWeight },
        { title: t("adjust.actual"), dataIndex: "actual_weight_oz", render: formatWeight },
        ...(internal
          ? [
              { title: t("adjust.reference"), dataIndex: "provider_reference" },
              { title: t("fields.cost"), dataIndex: "provider_amount", align: "right", render: (value) => formatMoney(value) },
            ]
          : []),
        { title: t("fields.price"), dataIndex: "amount", align: "right", render: (value) => formatMoney(value) },
      ]}
    />
  );
}

export default function LabelShipmentDrawer({ shipment, onClose, extra }) {
  const t = useTranslations("dashboard.labelShipments");
  const [adjustments, setAdjustments] = useState([]);
  const shipmentId = shipment?.id;

  // The list leaves weight differences out; the details fetch them.
  useEffect(() => {
    setAdjustments([]);
    if (!shipmentId) return undefined;
    let active = true;
    LabelShipmentsAPI.get(shipmentId)
      .then((response) => {
        if (active) setAdjustments(responseData(response)?.adjustments || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shipmentId]);
  const internal = Boolean(shipment?.customer);
  const rows = shipment
    ? [
        ["status", <LabelShipmentStatusTag key="status" status={shipment.status} />],
        ["customer", shipment.customer?.name],
        ["order", shipment.order?.number],
        ["reference", shipment.reference === shipment.order?.number ? null : shipment.reference],
        [
          "recipient",
          <div key="recipient">
            <div>{shipment.ship_to_name}</div>
            {addressLines(shipment).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>,
        ],
        ["phone", shipment.ship_to_phone],
        ["email", shipment.ship_to_email],
        ["weight", formatWeight(shipment.weight_oz)],
        ["dimensions", `${shipment.length_in} × ${shipment.width_in} × ${shipment.height_in} in`],
        ["service", [shipment.carrier, shipment.service_name].filter(Boolean).join(" · ")],
        ["price", shipment.price === null ? null : formatMoney(shipment.price)],
        ...(internal
          ? [
              ["cost", shipment.cost === null ? null : formatMoney(shipment.cost)],
              ["provider", shipment.provider ? providerName(shipment.provider) : null],
              ["providerLabelId", shipment.provider_label_id],
            ]
          : []),
        ["tracking", shipment.tracking_number ? <TrackingNumber key="t" shipment={shipment} /> : null],
        ["createdAt", date(shipment.created_at)],
        ["purchasedAt", date(shipment.purchased_at)],
        ["shippedAt", date(shipment.shipped_at)],
        [
          "store",
          shipment.store_update
            ? [
                t(`storeUpdate.${shipment.store_update.status}`),
                date(shipment.store_update.updated_at),
              ]
                .filter(Boolean)
                .join(" · ")
            : null,
        ],
        ["voidRequestedAt", date(shipment.void_requested_at)],
        ["voidedAt", date(shipment.voided_at)],
        [
          "review",
          shipment.review
            ? [
                t(`resolve.decisions.${shipment.review.decision}`),
                date(shipment.review.reviewed_at),
                shipment.review.note,
              ]
                .filter(Boolean)
                .join(" · ")
            : null,
        ],
      ].filter(([, value]) => value)
    : [];
  const note = ["purchasing", "void_pending", "review"].includes(shipment?.status)
    ? t(
        `statusNotes.${
          shipment.status === "void_pending" && shipment.void_reason === "label_file_missing"
            ? "missing_file"
            : shipment.status
        }`,
      )
    : null;

  return (
    <Drawer
      title={shipment?.number}
      open={Boolean(shipment)}
      onClose={onClose}
      width="min(560px, 100vw)"
      extra={extra}
      destroyOnHidden
    >
      {shipment ? (
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          {note ? <Alert type="info" showIcon message={note} /> : null}
          {["label_ready", "shipped"].includes(shipment.status) &&
          shipment.error_code === "VOID_REJECTED" ? (
            <Alert type="warning" showIcon message={t("statusNotes.void_rejected")} />
          ) : null}
          {shipment.status === "shipped" && shipment.store_update?.error_code ? (
            <Alert
              type={shipment.store_update.status === "failed" ? "error" : "info"}
              showIcon
              message={t(`storeUpdate.errors.${shipment.store_update.error_code}`)}
              description={t(
                shipment.store_update.status === "failed"
                  ? "storeUpdate.failedHelp"
                  : "storeUpdate.retryHelp",
              )}
            />
          ) : null}
          {internal && shipment.last_error?.message ? (
            <Alert type="error" showIcon message={shipment.last_error.message} />
          ) : null}
          <Descriptions
            column={1}
            size="small"
            bordered
            items={rows.map(([key, children]) => ({
              key,
              label: t(`fields.${key}`),
              children,
            }))}
          />
          {adjustments.length ? <Adjustments rows={adjustments} internal={internal} /> : null}
        </Space>
      ) : null}
    </Drawer>
  );
}
