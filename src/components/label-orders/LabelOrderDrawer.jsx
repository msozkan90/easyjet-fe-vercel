"use client";

import { useState } from "react";
import dayjs from "dayjs";
import { Alert, App as AntdApp, Button, Descriptions, Drawer, Form, Space } from "antd";
import { PrinterOutlined, SaveOutlined, TagOutlined } from "@ant-design/icons";
import {
  apiError,
  formatWeight,
  orderToFormValues,
  responseData,
  toPayload,
} from "@/components/label-shipments/labelShipment.helpers";
import { TrackingNumber } from "@/components/label-shipments/LabelShipmentDrawer";
import PackageFields from "@/components/label-shipments/PackageFields";
import usePrintShipmentLabel from "@/components/label-shipments/usePrintShipmentLabel";
import { useTranslations } from "@/i18n/use-translations";
import { LabelOrdersAPI } from "@/utils/api";
import {
  canBuyLabel,
  canPrintLabel,
  canRestoreOrder,
  formatDimensions,
  orderAddressLines,
} from "./labelOrder.helpers";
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

/** Weight and size of an order that has no label yet; the store no longer changes them after this. */
function PackageForm({ order, onSaved }) {
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.labelOrders");
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const save = async (values) => {
    setSaving(true);
    try {
      const saved = responseData(await LabelOrdersAPI.setPackage(order.id, toPayload(values)));
      setDirty(false);
      message.success(t("messages.packageSaved"));
      onSaved(saved);
    } catch (error) {
      message.error(apiError(error).message || t("messages.actionFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <h2 className="mt-0 mb-2 text-sm font-semibold">{t("fields.package")}</h2>
      <Form
        form={form}
        layout="vertical"
        size="small"
        requiredMark={false}
        initialValues={orderToFormValues(order)}
        disabled={saving}
        onValuesChange={() => setDirty(true)}
        onFinish={save}
      >
        <PackageFields />
        <Button
          type="primary"
          size="middle"
          htmlType="submit"
          icon={<SaveOutlined />}
          loading={saving}
          disabled={!dirty}
        >
          {t("actions.savePackage")}
        </Button>
      </Form>
    </section>
  );
}

export default function LabelOrderDrawer({ order, canManage, onBuy, onChange, onClose }) {
  const t = useTranslations("dashboard.labelOrders");
  const { printLabel, printingId } = usePrintShipmentLabel();
  const shipment = order?.shipment;
  const editable = Boolean(order) && canManage && canBuyLabel(order);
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
        ["weight", order.weight_oz && !editable ? formatWeight(order.weight_oz) : null],
        ["dimensions", editable ? null : formatDimensions(order)],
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
        editable ? (
          <Button type="primary" icon={<TagOutlined />} onClick={() => onBuy(order)}>
            {t("actions.buyLabel")}
          </Button>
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
          {canManage && canRestoreOrder(order) ? (
            <Alert type="info" showIcon message={t("cancelledHint")} />
          ) : null}
          {editable ? <PackageForm key={order.id} order={order} onSaved={onChange} /> : null}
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
