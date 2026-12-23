"use client";

import { Suspense } from "react";
import RequireRole from "@/components/common/Access/RequireRole";
import LabelShipmentForm from "@/components/label-shipments/LabelShipmentForm";

export default function NewLabelShipmentPage() {
  return (
    <RequireRole anyOfRoles={["customerAdmin", "customerWorker"]}>
      <Suspense fallback={null}>
        <LabelShipmentForm />
      </Suspense>
    </RequireRole>
  );
}
