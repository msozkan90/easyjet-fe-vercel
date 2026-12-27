"use client";

import { useEffect } from "react";
import { Button, Result, Spin } from "antd";
import { PrinterOutlined } from "@ant-design/icons";
import { useTranslations } from "@/i18n/use-translations";
import { LabelShipmentsAPI } from "@/utils/api";
import { formatMoney } from "@/utils/formatMoney";
import { TrackingNumber } from "./LabelShipmentDrawer";
import { responseData } from "./labelShipment.helpers";
import usePrintShipmentLabel from "./usePrintShipmentLabel";

const POLL_MS = 5000;

const RESULT_STATUS = {
  label_ready: "success",
  shipped: "success",
  voided: "warning",
  void_pending: "warning",
  review: "warning",
  purchasing: "info",
};

/** Shown once a purchase started; keeps polling while the carrier has not answered yet. */
export default function PurchaseResult({ shipment, onChange, extra = [] }) {
  const t = useTranslations("dashboard.labelShipments");
  const { printLabel, printingId } = usePrintShipmentLabel();
  const pending = ["purchasing", "void_pending"].includes(shipment.status);
  const missingFile = shipment.void_reason === "label_file_missing";
  const key = missingFile && shipment.status !== "label_ready" ? "missing_file" : shipment.status;

  useEffect(() => {
    if (!pending) return undefined;
    const timer = setInterval(async () => {
      try {
        onChange(responseData(await LabelShipmentsAPI.get(shipment.id)));
      } catch {
        // The next tick tries again.
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [onChange, pending, shipment.id]);

  const ready = ["label_ready", "shipped"].includes(shipment.status);
  return (
    <Result
      status={RESULT_STATUS[shipment.status] || "info"}
      icon={shipment.status === "purchasing" ? <Spin size="large" /> : undefined}
      title={t(`result.${key}.title`, { number: shipment.number })}
      subTitle={
        ready ? (
          <div className="flex flex-col items-center gap-1">
            <span>
              {shipment.service_name} · {formatMoney(shipment.price)}
            </span>
            <TrackingNumber shipment={shipment} />
          </div>
        ) : (
          t(`result.${key}.description`)
        )
      }
      extra={[
        ready && shipment.label_url ? (
          <Button
            key="print"
            type="primary"
            icon={<PrinterOutlined />}
            loading={printingId === shipment.id}
            onClick={() => printLabel(shipment)}
          >
            {t("actions.print")}
          </Button>
        ) : null,
        ...extra,
      ]}
    />
  );
}
