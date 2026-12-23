"use client";

import { Suspense } from "react";
import RequireRole from "@/components/common/Access/RequireRole";
import LabelShipmentForm from "@/components/label-shipments/LabelShipmentForm";
import { isLabelServiceCustomer } from "@/utils/labelService";

export default function NewLabelShipmentPage() {
  return (
    <RequireRole allow={isLabelServiceCustomer}>
      <Suspense fallback={null}>
        <LabelShipmentForm />
      </Suspense>
    </RequireRole>
  );
}
