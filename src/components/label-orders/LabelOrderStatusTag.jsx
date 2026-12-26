"use client";

import StatusTag from "@/components/ui/StatusTag";
import { useTranslations } from "@/i18n/use-translations";

export default function LabelOrderStatusTag({ status }) {
  const t = useTranslations("dashboard.labelOrders.status");
  return <StatusTag status={status}>{t(status)}</StatusTag>;
}
