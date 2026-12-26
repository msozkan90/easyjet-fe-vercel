"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import RequireRole from "@/components/common/Access/RequireRole";
import LabelOrdersView from "@/components/label-orders/LabelOrdersView";
import { isLabelServiceUser } from "@/utils/labelService";

// The sidebar links to both lists, so switching between them starts a new table.
function LabelOrders() {
  const awaiting = useSearchParams().get("view") === "awaiting";
  return <LabelOrdersView key={awaiting ? "awaiting" : "all"} awaiting={awaiting} />;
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
