"use client";

import { useCallback, useState } from "react";
import { App as AntdApp } from "antd";
import { useTranslations } from "@/i18n/use-translations";
import { printOrderLabel } from "@/utils/orderItemDesignDownloads";

/** Prints the stored label; until the file is copied to our storage the carrier's link opens. */
export default function usePrintShipmentLabel() {
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.labelShipments");
  const [printingId, setPrintingId] = useState(null);

  const printLabel = useCallback(
    async (shipment) => {
      if (!shipment?.label_url) return;
      if (!shipment.label_stored) {
        window.open(shipment.label_url, "_blank", "noopener,noreferrer");
        return;
      }
      setPrintingId(shipment.id);
      try {
        await printOrderLabel({ labelUrl: shipment.label_url });
      } catch {
        message.error(t("messages.printFailed"));
      } finally {
        setPrintingId(null);
      }
    },
    [message, t],
  );

  return { printLabel, printingId };
}
