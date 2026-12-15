import Link from "next/link";
import { useTranslations } from "@/i18n/use-translations";

const linkClassName =
  "rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium text-text! hover:border-brand-600 hover:text-brand-700!";

export default function RemakeOrderLinks({ links, detailPath }) {
  const t = useTranslations("dashboard.remakeOrderLinks");
  const sourceOrder = links?.source_order_number;
  const remakeOrders = links?.remake_order_numbers ?? [];

  if (!sourceOrder && !remakeOrders.length) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {sourceOrder ? (
        <Link
          className={linkClassName}
          href={`${detailPath}/${encodeURIComponent(sourceOrder)}`}
        >
          {t("source", { orderNumber: sourceOrder })}
        </Link>
      ) : null}
      {remakeOrders.map((orderNumber) => (
        <Link
          className={linkClassName}
          key={orderNumber}
          href={`${detailPath}/${encodeURIComponent(orderNumber)}`}
        >
          {t("remake", { orderNumber })}
        </Link>
      ))}
    </div>
  );
}
