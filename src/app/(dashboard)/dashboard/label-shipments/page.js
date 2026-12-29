"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import RequireRole from "@/components/common/Access/RequireRole";
import LabelShipmentsView from "@/components/label-shipments/LabelShipmentsView";
import { isLabelServiceUser } from "@/utils/labelService";
import { hasRole } from "@/utils/rbac";

const canOpen = (user) => hasRole(user, "systemAdmin") || isLabelServiceUser(user);

// The sidebar links to preset filters, so a new preset starts a new table.
function PresetLabelShipments() {
  const status = useSearchParams().get("status") || undefined;
  return <LabelShipmentsView key={status || "all"} initialStatus={status} />;
}

export default function LabelShipmentsPage() {
  return (
    <RequireRole allow={canOpen}>
      <Suspense fallback={null}>
        <PresetLabelShipments />
      </Suspense>
    </RequireRole>
  );
}
