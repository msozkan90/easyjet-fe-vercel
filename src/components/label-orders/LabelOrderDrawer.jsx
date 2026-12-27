"use client";

import dayjs from "dayjs";
import Link from "next/link";
import { Alert, Button, Descriptions, Drawer, Space } from "antd";
import { PrinterOutlined, TagOutlined } from "@ant-design/icons";
import { formatWeight } from "@/components/label-shipments/labelShipment.helpers";
import { TrackingNumber } from "@/components/label-shipments/LabelShipmentDrawer";
import usePrintShipmentLabel from "@/components/label-shipments/usePrintShipmentLabel";
import { useTranslations } from "@/i18n/use-translations";
import { buyLabelPath, canPrintLabel, formatDimensions, orderAddressLines } from "./labelOrder.helpers";
import LabelOrderStatusTag from "./LabelOrderStatusTag";

const date = (value, format = "YYYY-MM-DD HH:mm") => (value ? dayjs(value).format(format) : null);

function OrderItem({ item }) {
  return (
    <li className="flex gap-3 border-b border-line py-3 last:border-b-0">
      {item.image_url ? (
        <img
          src={item.image_url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-14 w-14 shrink-0 rounded-md border border-line object-contain"
        />
      ) : null}
      <div className="min-w-0">
        <div className="wrap-anywhere">
          <span className="font-semibold">{item.quantity} ×</span> {item.name || item.sku || "-"}
        </div>
        {item.sku ? <div className="text-xs text-text-secondary">SKU: {item.sku}</div> : null}
        {(item.options || []).map((option, index) => (
          <div key={index} className="text-xs text-text-secondary wrap-anywhere">
            {[option.name, option.value].filter(Boolean).join(": ")}
          </div>
        ))}
      </div>
    </li>
  );
}

export default function LabelOrderDrawer({ order, canBuy, onClose }) {
  const t = useTranslations("dashboard.labelOrders");
  const { printLabel, printingId } = usePrintShipmentLabel();
  const shipment = order?.shipment;
  const buyPath = order && canBuy ? buyLabelPath(order) : null;
  const rows = order
    ? [
        ["status", <LabelOrderStatusTag key="status" status={order.status} />],
        ["customer", order.customer?.name],
        [
          "recipient",
          <div key="recipient">
            {[order.ship_to_name, ...orderAddressLines(order)].filter(Boolean).map((line, index) => (
              <div key={index}>{line}</div>
            ))}
          </div>,
        ],
        ["phone", order.ship_to_phone],
        ["email", order.ship_to_email],
        ["weight", order.weight_oz ? formatWeight(order.weight_oz) : null],
        ["dimensions", formatDimensions(order)],
        ["shipment", shipment?.number],
        ["service", [shipment?.carrier, shipment?.service_name].filter(Boolean).join(" · ")],
        [
          "tracking",
          shipment?.tracking_number ? <TrackingNumber key="tracking" shipment={shipment} /> : null,
        ],
        ["orderDate", date(order.order_date)],
        ["shipBy", date(order.ship_by_date, "YYYY-MM-DD")],
        ["syncedAt", date(order.synced_at)],
      ].filter(([, value]) => value)
    : [];
  // What is missing matters only while the order waits for a label.
  const issues = ["missing_info", "international"].includes(order?.status) ? order.issues : [];

  return (
    <Drawer
      title={order?.order_number}
      open={Boolean(order)}
      onClose={onClose}
      width="min(560px, 100vw)"
      destroyOnHidden
      extra={
        buyPath ? (
          <Link href={buyPath}>
            <Button type="primary" icon={<TagOutlined />}>
              {t("actions.buyLabel")}
            </Button>
          </Link>
        ) : order && canPrintLabel(order) ? (
          <Button
            icon={<PrinterOutlined />}
            loading={printingId === shipment.id}
            onClick={() => printLabel(shipment)}
          >
            {t("actions.print")}
          </Button>
        ) : null
      }
    >
      {order ? (
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          {issues.length ? (
            <Alert
              type="warning"
              showIcon
              message={issues.map((issue) => (
                <div key={issue}>{t(`issues.${issue}`)}</div>
              ))}
            />
          ) : null}
          {order.warnings.length ? (
            <Alert
              type="warning"
              showIcon
              message={order.warnings.map((key) => (
                <div key={key}>{t(`warnings.${key}`)}</div>
              ))}
            />
          ) : null}
          <Descriptions
            column={1}
            size="small"
            bordered
            items={rows.map(([key, children]) => ({ key, label: t(`fields.${key}`), children }))}
          />
          <section>
            <h2 className="m-0 text-sm font-semibold">{t("fields.items")}</h2>
            <ul className="m-0 list-none p-0">
              {(order.items || []).map((item, index) => (
                <OrderItem key={index} item={item} />
              ))}
            </ul>
          </section>
        </Space>
      ) : null}
    </Drawer>
  );
}
