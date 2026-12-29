"use client";

import { Result, Button, Skeleton } from "antd";
import { useSelector } from "react-redux";
import { hasAnyRole, can } from "@/utils/rbac";
import { useTranslations } from "@/i18n/use-translations";

export default function RequireRole({
  anyOfRoles = [],
  anyOfPerms = [],
  anyOfCategories = [],
  allow,
  children,
}) {
  const user = useSelector((s) => s.auth.user);
  const authStatus = useSelector((s) => s.auth.status);
  const tForbidden = useTranslations("rbac.forbidden");
  const grantedByRole = anyOfRoles.length === 0 || hasAnyRole(user, anyOfRoles);
  const grantedByPerm =
    anyOfPerms.length === 0 || anyOfPerms.some((p) => can(user, p));
  const categoryNames = new Set(
    (user?.user_categories || [])
      .map((category) => {
        if (!category) return null;
        if (typeof category === "string") return category.trim().toLowerCase();
        return String(category?.name || "")
          .trim()
          .toLowerCase();
      })
      .filter(Boolean),
  );
  const grantedByCategory =
    anyOfCategories.length === 0 ||
    anyOfCategories.some((name) =>
      categoryNames.has(
        String(name || "")
          .trim()
          .toLowerCase(),
      ),
    );
  const granted = grantedByRole && grantedByPerm && grantedByCategory && (!allow || Boolean(allow(user)));

  // The session is still loading: show a placeholder instead of flashing 403.
  if (!user && authStatus !== "failed") {
    return <Skeleton active paragraph={{ rows: 6 }} />;
  }

  if (!granted) {
    return (
      <Result
        status="403"
        title="403"
        subTitle={tForbidden("subtitle")}
        extra={
          <Button type="primary" href="/dashboard">
            {tForbidden("backToDashboard")}
          </Button>
        }
      />
    );
  }
  return children;
}
