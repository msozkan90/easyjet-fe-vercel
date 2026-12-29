"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import RequireRole from "@/components/common/Access/RequireRole";
import LabelOrdersView from "@/components/label-orders/LabelOrdersView";
import { isLabelServiceUser } from "@/utils/labelService";

// The sidebar links to every list, so switching between them starts a new table.
function LabelOrders() {
  const requested = useSearchParams().get("view");
  const view = ["awaiting", "cancelled"].includes(requested) ? requested : "all";
  return <LabelOrdersView key={view} view={view} />;
}

export default function LabelOrdersPage() {
  return (
    <RequireRole allow={isLabelServiceUser}>
      <Suspense fallback={null}>
        <LabelOrders />
      </Suspense>
    </RequireRole>
  );
}
