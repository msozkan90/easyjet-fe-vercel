"use client";

import StatusTag from "@/components/ui/StatusTag";
import { useTranslations } from "@/i18n/use-translations";

export default function LabelShipmentStatusTag({ status, ...rest }) {
  const t = useTranslations("dashboard.labelShipments.status");
  return (
    <StatusTag status={status} {...rest}>
      {t(status)}
    </StatusTag>
  );
}
