"use client";

import Link from "next/link";
import { Button } from "antd";
import { SafetyCertificateOutlined, ShopOutlined } from "@ant-design/icons";
import { translateOrFallback } from "@/components/settings/settings.helpers";
import { EmptyState } from "@/components/ui/StateView";

/** `storeName` is the store a label service customer got from the company. */
export default function IntegrationsPlaceholder({ tSettings, storeName }) {
  if (storeName) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState
          icon={<ShopOutlined />}
          title={storeName}
          description={tSettings("integrations.assignedStore")}
          action={
            <Link href="/dashboard/label-orders">
              <Button>{tSettings("integrations.viewOrders")}</Button>
            </Link>
          }
        />
      </div>
    );
  }
  const title = translateOrFallback(
    tSettings,
    "integrations.restrictedTitle",
    "ShipStation is managed by your company"
  );
  const description = translateOrFallback(
    tSettings,
    "integrations.restrictedDescription",
    "Contact your EasyJet administrator to request access."
  );

  return (
    <div className="rounded-xl border border-line bg-surface">
      <EmptyState
        icon={<SafetyCertificateOutlined />}
        title={title}
        description={description}
      />
    </div>
  );
}
