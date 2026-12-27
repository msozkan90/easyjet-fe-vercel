"use client";

import { Avatar, Layout, Menu, Tooltip } from "antd";
import {
  DashboardOutlined,
  ShoppingCartOutlined,
  ClockCircleOutlined,
  UnorderedListOutlined,
  SettingOutlined,
  ApartmentOutlined,
  TeamOutlined,
  ShoppingOutlined,
  CloseCircleOutlined,
  LineChartOutlined,
  BankOutlined,
  DollarOutlined,
  GoldOutlined,
  ShopOutlined,
  AntDesignOutlined,
  PartitionOutlined,
  AppstoreOutlined,
  BgColorsOutlined,
  GatewayOutlined,
  PictureOutlined,
  DollarCircleOutlined,
  TagsOutlined,
  BarChartOutlined,
  UserOutlined,
  ApiOutlined,
  InboxOutlined,
  PlusCircleOutlined,
  SendOutlined,
  StopOutlined,
  WarningOutlined,
} from "@ant-design/icons";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setActiveNav } from "@/redux/features/uiSlice";
import Image from "next/image";
import { useTranslations } from "@/i18n/use-translations";
import { palette } from "@/theme/tokens";
import { categoryRequiresSubCategory } from "@/utils/categorySubCategory";
import { isLabelServiceCompanyAdmin, isLabelServiceUser } from "@/utils/labelService";
import { findActiveNavItem } from "./navMatching";

const { Sider } = Layout;

export const SIDEBAR_WIDTH = 248;
export const SIDEBAR_COLLAPSED_WIDTH = 68;

export default function Sidebar({ collapsed, variant = "sider", onNavigate }) {
  const isDrawer = variant === "drawer";
  const isCollapsed = !isDrawer && collapsed;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const user = useSelector((s) => s.auth.user);
  const roles = user?.roles || [];
  const isSystemAdmin = roles.includes("systemadmin");
  const isCompanyAdmin = roles.includes("companyadmin");
  const isCompanyCompletedWorker = roles.includes("companycompletedworker");
  const isShipmentWorker = roles.includes("companyshipmentworker");
  const isPartnerAdmin = roles.includes("partneradmin");
  const isCustomerAdmin = roles.includes("customeradmin");
  const userCategoryNames = new Set(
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
  const hasTransferOrderCategory =
    userCategoryNames.has("transfer") || userCategoryNames.has("transfers");
  const hasStandardProductVariationCategory =
    userCategoryNames.has("print") ||
    userCategoryNames.has("apparel") ||
    userCategoryNames.has("engraving");
  const showCompanyOrdersMenu =
    isCompanyAdmin && hasStandardProductVariationCategory;
  const showCompanyTransferOrdersMenu =
    isCompanyAdmin && hasTransferOrderCategory;
  const showPartnerOrdersMenu =
    isPartnerAdmin && hasStandardProductVariationCategory;
  const showPartnerTransferOrdersMenu =
    isPartnerAdmin && hasTransferOrderCategory;
  const showCustomerProductMapperMenu =
    isCustomerAdmin && !hasTransferOrderCategory;
  const isFinancialUser = isSystemAdmin || isCompanyAdmin || isPartnerAdmin || isCustomerAdmin;
  const categoriesData = useSelector((s) => {
    s?.categories?.listWithSubCategories;

    return s?.categories?.listWithSubCategories;
  });
  const tSidebar = useTranslations("dashboard.sidebar");
  const tProfileRoles = useTranslations("dashboard.profile.roles");

  const userDisplayName =
    user?.displayName ||
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.email ||
    "—";
  const primaryRole = String(roles[0] || "")
    .trim()
    .toLowerCase();
  const translatedRole = tProfileRoles(primaryRole || "fallback");
  const userRoleLabel = translatedRole.startsWith("dashboard.profile.roles.")
    ? user?.role?.name || primaryRole || tProfileRoles("fallback")
    : translatedRole;
  const userEntityName = String(user?.entity?.entity_name || "").trim();
  const userInitials =
    [user?.first_name, user?.last_name]
      .filter(Boolean)
      .map((part) => String(part).trim().charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase() || userDisplayName.charAt(0).toUpperCase();

  const userCategoryIds = new Set(
    (user?.user_categories || [])
      .map((category) => {
        if (!category) return null;
        if (typeof category === "string" || typeof category === "number") {
          return String(category);
        }
        return (
          category.id ||
          category.category_id ||
          category.categoryId ||
          category.value
        );
      })
      .filter(Boolean)
      .map(String),
  );

  const categoriesList = (() => {
    if (Array.isArray(categoriesData)) return categoriesData;
    if (Array.isArray(categoriesData?.items)) return categoriesData.items;
    if (Array.isArray(categoriesData?.data)) return categoriesData.data;
    return [];
  })();

  const filteredCategories = categoriesList.filter((category) =>
    userCategoryIds.has(String(category?.id)),
  );

  const transferCategories = filteredCategories.filter((category) => {
    const categoryName = String(category?.name || "")
      .trim()
      .toLowerCase();
    return categoryName === "transfer" || categoryName === "transfers";
  });
  const standardCategories = filteredCategories.filter((category) => {
    const categoryName = String(category?.name || "")
      .trim()
      .toLowerCase();
    return (
      categoryName === "print" ||
      categoryName === "engraving" ||
      categoryName === "apparel"
    );
  });

  const transferOrderSubCategoryMenuItems = transferCategories.flatMap(
    (category) => {
      const subCategories = Array.isArray(category?.sub_categories)
        ? category.sub_categories
        : [];

      const subCategoryMenuItems = subCategories
        .filter((subCategory) => subCategory?.id)
        .map((subCategory) => ({
          key: `transfer-order-list-sub-${category.id}-${subCategory.id}`,
          className: "sidebar-subcategory-item",
          icon: <TagsOutlined />,
          label: (
            <Link
              href={`/dashboard/transfer-orders/orders?subCategoryId=${encodeURIComponent(
                subCategory.id,
              )}`}
            >
              {subCategory.name || tSidebar("order.transferOrdersList")}
            </Link>
          ),
        }));

      return [
        ...subCategoryMenuItems,
        {
          key: `transfer-order-list-others-${category.id}`,
          className: "sidebar-subcategory-item sidebar-subcategory-item--other",
          icon: <TagsOutlined />,
          label: (
            <Link href="/dashboard/transfer-orders/orders?withoutSubCategory=1">
              {tSidebar("order.others")}
            </Link>
          ),
        },
      ];
    },
  );

  const buildCategoryMenuItems = () =>
    standardCategories.map((category) => {
      const subCategories = Array.isArray(category?.sub_categories)
        ? category.sub_categories
        : [];

      const categoryItems = [
        {
          key: `category-${category.id}-view-order`,
          label: (
            <Link href={`/dashboard/orders/${category.id}/view-order`}>
              {tSidebar("order.viewOrder")}
            </Link>
          ),
        },
        {
          key: `category-${category.id}-pdfs`,
          label: (
            <Link href={`/dashboard/orders/${category.id}/pdfs`}>
              {tSidebar("order.ordersPdf")}
            </Link>
          ),
        },
        {
          key: `category-${category.id}-design-flaws`,
          label: (
            <Link href={`/dashboard/orders/${category.id}/design-flaws`}>
              {tSidebar("order.designFlaws")}
            </Link>
          ),
        },
        {
          key: `category-${category.id}-design-flaw-records`,
          label: (
            <Link href={`/dashboard/orders/${category.id}/design-flaw-records`}>
              {tSidebar("order.designFlawRecords")}
            </Link>
          ),
        },
        {
          key: `category-${category.id}-printer`,
          label: (
            <Link href={`/dashboard/orders/${category.id}/printer`}>
              {tSidebar("orders.scanner")}
            </Link>
          ),
        },
        {
          key: `category-${category.id}-report-scrape`,
          label: (
            <Link href={`/dashboard/orders/${category.id}/report-scrape`}>
              {tSidebar("orders.reportScrape")}
            </Link>
          ),
        },
      ];

      const subCategoryItems = subCategories.map((subCategory) => ({
        key: `subcategory-${category.id}-${subCategory.id}`,
        className: "sidebar-subcategory-item",
        icon: <TagsOutlined />,
        label: subCategory.name || tSidebar("common.subCategory"),
        children: [
          {
            key: `subcategory-${category.id}-${subCategory.id}-view-order`,
            label: (
              <Link
                href={`/dashboard/orders/${category.id}/${subCategory.id}/view-order`}
              >
                {tSidebar("order.viewOrder")}
              </Link>
            ),
          },
          {
            key: `subcategory-${category.id}-${subCategory.id}-pdfs`,
            label: (
              <Link
                href={`/dashboard/orders/${category.id}/${subCategory.id}/pdfs`}
              >
                {tSidebar("order.ordersPdf")}
              </Link>
            ),
          },
          {
            key: `subcategory-${category.id}-${subCategory.id}-design-flaws`,
            label: (
              <Link
                href={`/dashboard/orders/${category.id}/${subCategory.id}/design-flaws`}
              >
                {tSidebar("order.designFlaws")}
              </Link>
            ),
          },
          {
            key: `subcategory-${category.id}-${subCategory.id}-design-flaw-records`,
            label: (
              <Link
                href={`/dashboard/orders/${category.id}/${subCategory.id}/design-flaw-records`}
              >
                {tSidebar("order.designFlawRecords")}
              </Link>
            ),
          },
          {
            key: `subcategory-${category.id}-${subCategory.id}-printer`,
            label: (
              <Link
                href={`/dashboard/orders/${category.id}/${subCategory.id}/printer`}
              >
                {tSidebar("orders.scanner")}
              </Link>
            ),
          },
          {
            key: `subcategory-${category.id}-${subCategory.id}-report-scrape`,
            label: (
              <Link
                href={`/dashboard/orders/${category.id}/${subCategory.id}/report-scrape`}
              >
                {tSidebar("orders.reportScrape")}
              </Link>
            ),
          },
        ],
      }));

      return {
        key: `category-${category.id}`,
        className: "sidebar-category-item",
        icon: <AppstoreOutlined />,
        label: category.name || tSidebar("common.category"),
        children: categoryRequiresSubCategory(category.name)
          ? subCategoryItems
          : [...categoryItems, ...subCategoryItems],
      };
    });

  const buildTransferCategoryMenuItems = () =>
    transferCategories.map((category) => {
      const subCategories = Array.isArray(category?.sub_categories)
        ? category.sub_categories
        : [];

      const subCategoryItems = subCategories
        .filter((subCategory) => subCategory?.id)
        .map((subCategory) => ({
          key: `transfer-subcategory-${category.id}-${subCategory.id}`,
          className: "sidebar-subcategory-item",
          icon: <TagsOutlined />,
          label: subCategory.name || tSidebar("common.subCategory"),
          children: [
            {
              key: `transfer-subcategory-${category.id}-${subCategory.id}-view-order`,
              label: (
                <Link
                  href={`/dashboard/transfer-orders/${category.id}/${subCategory.id}/view-order`}
                >
                  {tSidebar("order.viewOrder")}
                </Link>
              ),
            },
            {
              key: `transfer-subcategory-${category.id}-${subCategory.id}-printer`,
              label: (
                <Link
                  href={`/dashboard/transfer-orders/${category.id}/${subCategory.id}/printer`}
                >
                  {tSidebar("orders.scanner")}
                </Link>
              ),
            },
          ],
        }));

      return {
        key: `transfer-category-${category.id}`,
        className: "sidebar-category-item",
        icon: <AppstoreOutlined />,
        label: category.name || tSidebar("common.transfer"),
        children: [
          ...subCategoryItems,
          {
            key: `transfer-subcategory-${category.id}-others`,
            className:
              "sidebar-subcategory-item sidebar-subcategory-item--other",
            icon: <TagsOutlined />,
            label: tSidebar("order.others"),
            children: [
              {
                key: `transfer-subcategory-${category.id}-others-view-order`,
                label: (
                  <Link
                    href={`/dashboard/transfer-orders/${category.id}/others/view-order`}
                  >
                    {tSidebar("order.viewOrder")}
                  </Link>
                ),
              },
              {
                key: `transfer-subcategory-${category.id}-others-printer`,
                label: (
                  <Link
                    href={`/dashboard/transfer-orders/${category.id}/others/printer`}
                  >
                    {tSidebar("orders.scanner")}
                  </Link>
                ),
              },
            ],
          },
        ],
      };
    });

  const buildShipmentOrdersMenuItem = () => ({
    key: "shipment-orders",
    icon: <ShoppingCartOutlined />,
    label: tSidebar("orders.title"),
    children: [
      {
        key: "shipment-orders-view-order",
        label: (
          <Link href="/dashboard/orders/view-order">
            {tSidebar("orders.view")}
          </Link>
        ),
      },
      {
        key: "shipment-orders-printer",
        label: (
          <Link href="/dashboard/orders/printer">
            {tSidebar("orders.scanner")}
          </Link>
        ),
      },
    ],
  });

  const buildShipmentTransferOrdersMenuItem = () => ({
    key: "shipment-transfer-orders",
    icon: <ShoppingCartOutlined />,
    label: tSidebar("order.transferOrders"),
    children: [
      {
        key: "shipment-transfer-orders-view-order",
        label: (
          <Link href="/dashboard/transfer-orders/view-order">
            {tSidebar("order.viewOrder")}
          </Link>
        ),
      },
      {
        key: "shipment-transfer-orders-printer",
        label: (
          <Link href="/dashboard/transfer-orders/printer">
            {tSidebar("orders.scanner")}
          </Link>
        ),
      },
    ],
  });

  const menuLink = (key, href, icon, label) => ({
    key,
    icon,
    label: <Link href={href}>{label}</Link>,
  });

  // Shared by production companies, partners and the label service company.
  const customerMenuGroup = {
    key: "customer",
    icon: <ApartmentOutlined />,
    label: tSidebar("customer.title"),
    children: [
      {
        key: "customer-list",
        icon: <ApartmentOutlined />,
        label: (
          <Link href="/dashboard/customer">
            {tSidebar("customer.customers")}
          </Link>
        ),
      },
      {
        key: "customer-admins",
        icon: <TeamOutlined />,
        label: (
          <Link href="/dashboard/customer/admins">
            {tSidebar("customer.admins")}
          </Link>
        ),
      },
      // {
      //   key: "customer-permissions",
      //   icon: <SettingOutlined />,
      //   label: (
      //     <Link href="/dashboard/customer/permissions">
      //       {tSidebar("customer.permissions")}
      //     </Link>
      //   ),
      // },
    ],
  };

  const myCompanyMenuGroup = {
    key: "my-company",
    icon: <ApartmentOutlined />,
    label: tSidebar("myCompany.title"),
    children: [
      {
        key: "my-company-users",
        icon: <TeamOutlined />,
        label: (
          <Link href="/dashboard/company/users">
            {tSidebar("myCompany.users")}
          </Link>
        ),
      },
      {
        key: "my-company-settings",
        icon: <SettingOutlined />,
        label: (
          <Link href="/dashboard/company/permissions">
            {tSidebar("myCompany.settings")}
          </Link>
        ),
      },
      {
        key: "my-company-user-metrics",
        icon: <BarChartOutlined />,
        label: (
          <Link href="/dashboard/company/user-metrics">
            {tSidebar("myCompany.userMetrics")}
          </Link>
        ),
      },
    ],
  };

  const companyAdminDivider = {
    type: "divider",
    key: "company-admin-divider",
    // kalınlaştır divider
    style: { borderBottom: "1px solid #1A3446", margin: "14px 0" },
  };

  // Label service users buy shipping labels only: no products, orders or production.
  // Their menu keeps the same groups as everyone else's.
  const buildLabelServiceItems = () => {
    const isLabelCompany = isLabelServiceCompanyAdmin(user);
    const shipmentsLink = (label) =>
      menuLink("label-shipments", "/dashboard/label-shipments", <SendOutlined />, label);
    const ordersMenuGroup = {
      key: "label-orders-group",
      icon: <ShoppingCartOutlined />,
      label: tSidebar("orders.title"),
      children: [
        menuLink(
          "label-orders-awaiting",
          "/dashboard/label-orders?view=awaiting",
          <ClockCircleOutlined />,
          tSidebar("labelOrders.awaiting"),
        ),
        menuLink(
          "label-orders",
          "/dashboard/label-orders",
          <UnorderedListOutlined />,
          tSidebar("labelOrders.all"),
        ),
        menuLink(
          "label-orders-cancelled",
          "/dashboard/label-orders?view=cancelled",
          <StopOutlined />,
          tSidebar("labelOrders.cancelled"),
        ),
      ],
    };
    const financialMenuGroup = {
      key: "financial",
      icon: <DollarOutlined />,
      label: tSidebar("financial.title"),
      children: [
        ...(isCustomerAdmin
          ? [
              menuLink(
                "wallet-topups",
                "/dashboard/financial/topups",
                <DollarOutlined />,
                tSidebar("financial.topupList"),
              ),
            ]
          : []),
        {
          key: "financial-report",
          icon: <BankOutlined />,
          label: tSidebar("financial.report"),
          children: [
            {
              key: "shipment-report",
              label: (
                <Link href="/dashboard/shipment-report">
                  {tSidebar("financial.shipmentReport")}
                </Link>
              ),
            },
          ],
        },
        ...(isCustomerAdmin
          ? [
              menuLink(
                "wallet-transactions",
                "/dashboard/wallet-transactions",
                <LineChartOutlined />,
                tSidebar("financial.walletTransactions"),
              ),
            ]
          : []),
      ],
    };
    if (isLabelCompany) {
      return [
        ordersMenuGroup,
        shipmentsLink(tSidebar("labelShipments.list")),
        financialMenuGroup,
        customerMenuGroup,
        companyAdminDivider,
        myCompanyMenuGroup,
      ];
    }
    return [
      ordersMenuGroup,
      {
        key: "label-shipment-group",
        icon: <SendOutlined />,
        label: tSidebar("labelShipments.list"),
        children: [
          menuLink(
            "label-shipment-new",
            "/dashboard/label-shipments/new",
            <PlusCircleOutlined />,
            tSidebar("labelShipments.new"),
          ),
          shipmentsLink(tSidebar("labelShipments.all")),
        ],
      },
      ...(isCustomerAdmin ? [financialMenuGroup] : []),
    ];
  };

  const items = isLabelServiceUser(user) ? buildLabelServiceItems() : [
    {
      key: "dashboard",
      icon: <DashboardOutlined />,
      label: <Link href="/dashboard">{tSidebar("dashboard")}</Link>,
    },
    ...(isCompanyCompletedWorker ? buildCategoryMenuItems() : []),
    ...(isCompanyCompletedWorker ? buildTransferCategoryMenuItems() : []),
    ...(isShipmentWorker && hasStandardProductVariationCategory
      ? [buildShipmentOrdersMenuItem()]
      : []),
    ...(isShipmentWorker && hasTransferOrderCategory
      ? [buildShipmentTransferOrdersMenuItem()]
      : []),
    ...(isFinancialUser
      ? [
          {
            key: "financial",
            icon: <DollarOutlined />,
            label: tSidebar("financial.title"),
            children: [
              ...(!isSystemAdmin ? [{
                key: "wallet-topups",
                icon: <DollarOutlined />,
                label: (
                  <Link href="/dashboard/financial/topups">
                    {tSidebar("financial.topupList")}
                  </Link>
                ),
              }] : []),
              ...(isSystemAdmin || isCompanyAdmin || isPartnerAdmin || isCustomerAdmin
                ? [
                    {
                      key: "financial-report",
                      icon: <BankOutlined />,
                      label: tSidebar("financial.report"),
                      children: [
                        ...((showCompanyOrdersMenu ||
                          (isCustomerAdmin && hasStandardProductVariationCategory))
                          ? [
                              {
                                key: "order-report",
                                label: (
                                  <Link href="/dashboard/order-report">
                                    {tSidebar("financial.orderReport")}
                                  </Link>
                                ),
                              },
                            ]
                          : []),
                        ...((showCompanyTransferOrdersMenu ||
                          (isCustomerAdmin && hasTransferOrderCategory))
                          ? [
                              {
                                key: "transfer-order-report",
                                label: (
                                  <Link href="/dashboard/transfer-order-report">
                                    {tSidebar("financial.transferOrderReport")}
                                  </Link>
                                ),
                              },
                            ]
                          : []),
                        ...(isSystemAdmin || isCompanyAdmin || isCustomerAdmin
                          ? [{
                              key: "shipment-report",
                              label: (
                                <Link href="/dashboard/shipment-report">
                                  {tSidebar("financial.shipmentReport")}
                                </Link>
                              ),
                            }]
                          : []),
                      ],
                    },
                    // Entity admins only (this branch); workers never see it.
                    {
                      key: "wallet-transactions",
                      icon: <LineChartOutlined />,
                      label: (
                        <Link href="/dashboard/wallet-transactions">
                          {tSidebar("financial.walletTransactions")}
                        </Link>
                      ),
                    },
                    ...(hasTransferOrderCategory
                      ? [
                          {
                            key: "transfer-payment-management",
                            icon: <BankOutlined />,
                            label: tSidebar(
                              "financial.transferPaymentManagement",
                            ),
                            children: [
                              ...(isCompanyAdmin || isCustomerAdmin
                                ? [
                                    {
                                      key: "transfer-payment-management-pending",
                                      label: (
                                        <Link
                                          href={
                                            isCompanyAdmin
                                              ? "/dashboard/payment-management"
                                              : "/dashboard/transfer-payments/processing"
                                          }
                                        >
                                          {tSidebar(
                                            isCompanyAdmin
                                              ? "financial.paymentStatuses.pending"
                                              : "financial.paymentStatuses.processing",
                                          )}
                                        </Link>
                                      ),
                                    },
                                  ]
                                : []),
                              ...(isCompanyAdmin || isPartnerAdmin
                                ? [
                                    {
                                      key: "transfer-payment-management-processing",
                                      label: (
                                        <Link href="/dashboard/payment-management/processing">
                                          {tSidebar(
                                            "financial.paymentStatuses.processing",
                                          )}
                                        </Link>
                                      ),
                                    },
                                  ]
                                : []),
                              {
                                key: "transfer-payment-management-completed",
                                label: (
                                  <Link
                                    href={
                                      isCustomerAdmin
                                        ? "/dashboard/transfer-payments/completed"
                                        : "/dashboard/payment-management/completed"
                                    }
                                  >
                                    {tSidebar(
                                      "financial.paymentStatuses.completed",
                                    )}
                                  </Link>
                                ),
                              },
                            ],
                          },
                        ]
                      : []),
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(isSystemAdmin
      ? [
          {
            key: "financial-admin",
            icon: <DollarOutlined />,
            label: tSidebar("financial.adminTitle"),
            children: [
              {
                key: "financial-admin-topups",
                icon: <BankOutlined />,
                label: (
                  <Link href="/dashboard/financial/admin/topups">
                    {tSidebar("financial.adminTopups")}
                  </Link>
                ),
              },
              {
                key: "financial-admin-funding-accounts",
                icon: <DollarCircleOutlined />,
                label: (
                  <Link href="/dashboard/financial/admin/funding-accounts">
                    {tSidebar("financial.fundingAccounts")}
                  </Link>
                ),
              },
            ],
          },
          {
            key: "shipping-admin",
            icon: <TagsOutlined />,
            label: tSidebar("shippingAdmin.title"),
            children: [
              menuLink(
                "label-shipments",
                "/dashboard/label-shipments",
                <SendOutlined />,
                tSidebar("labelShipments.adminList"),
              ),
              menuLink(
                "label-shipments-review",
                "/dashboard/label-shipments?status=review",
                <WarningOutlined />,
                tSidebar("labelShipments.review"),
              ),
              {
                key: "shipping-admin-parkbey-manifests",
                icon: <TagsOutlined />,
                label: (
                  <Link href="/dashboard/shipping-admin/parkbey-manifests">
                    {tSidebar("shippingAdmin.parkbeyManifests")}
                  </Link>
                ),
              },
            ],
          },
        ]
      : []),
    ...(isCompanyAdmin
      ? [
          {
            key: "partner",
            icon: <PartitionOutlined />,
            label: tSidebar("partner.title"),
            children: [
              {
                key: "partner-list",
                icon: <PartitionOutlined />,
                label: (
                  <Link href="/dashboard/partner">
                    {tSidebar("partner.partners")}
                  </Link>
                ),
              },
              {
                key: "partner-admins",
                icon: <TeamOutlined />,
                label: (
                  <Link href="/dashboard/partner/admins">
                    {tSidebar("partner.admins")}
                  </Link>
                ),
              },
              {
                key: "partner-permissions",
                icon: <SettingOutlined />,
                label: (
                  <Link href="/dashboard/partner/permissions">
                    {tSidebar("partner.permissions")}
                  </Link>
                ),
              },
            ],
          },
          ...(hasStandardProductVariationCategory
            ? [
                {
                  key: "product-variation",
                  icon: <AppstoreOutlined />,
                  label: tSidebar("productVariation.title"),
                  children: [
                    {
                      key: "product-variation-products",
                      icon: <AppstoreOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/products">
                          {tSidebar("productVariation.products")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-variation-sizes",
                      icon: <TagsOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/sizes">
                          {tSidebar("productVariation.sizes")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-variation-colors",
                      icon: <BgColorsOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/colors">
                          {tSidebar("productVariation.colors")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-variation-catalog",
                      icon: <AppstoreOutlined />,
                      label: <Link href="/dashboard/product-variation/catalog">{tSidebar("productVariation.catalog")}</Link>,
                    },
                    {
                      key: "product-variation-packages",
                      icon: <InboxOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/packages">
                          {tSidebar("productVariation.packages")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-variation-positions",
                      icon: <GatewayOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/positions">
                          {tSidebar("productVariation.positions")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-variation-additional-prices",
                      icon: <DollarCircleOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/additional-prices">
                          {tSidebar("productVariation.additionalPrices")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-variation-stock",
                      icon: <DollarOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/stock">
                          {tSidebar("productVariation.stock")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-variation-prices",
                      icon: <DollarOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/prices">
                          {tSidebar("productVariation.prices")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-variation-price-packages",
                      icon: <GoldOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/price-packages">
                          {tSidebar("productVariation.pricePackages")}
                        </Link>
                      ),
                    },
                  ],
                },
              ]
            : []),
          ...(hasTransferOrderCategory
            ? [
                {
                  key: "transfer-product-variation",
                  icon: <AppstoreOutlined />,
                  label: tSidebar("transferProductVariation.title"),
                  children: [
                    {
                      key: "transfer-product-variation-products",
                      icon: <AppstoreOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-product-variation/products">
                          {tSidebar("transferProductVariation.products")}
                        </Link>
                      ),
                    },
                    {
                      key: "transfer-product-variation-prices",
                      icon: <DollarOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-product-variation/prices">
                          {tSidebar("transferProductVariation.prices")}
                        </Link>
                      ),
                    },
                  ],
                },
              ]
            : []),
        ]
      : []),
    ...(isCompanyAdmin
      ? [
          customerMenuGroup,
        ]
      : []),
    ...(isCustomerAdmin
      ? [
          ...(showCustomerProductMapperMenu
            ? [
                {
                  key: "product-catalog",
                  icon: <ShopOutlined />,
                  label: <Link href="/dashboard/product-catalog">{tSidebar("productCatalog")}</Link>,
                },
                {
                  key: "product-mapper",
                  icon: <AppstoreOutlined />,
                  label: tSidebar("productMapper.title"),
                  children: [
                    {
                      key: "product-mapper-products",
                      icon: <AppstoreOutlined />,
                      label: (
                        <Link href="/dashboard/product-mapper/products">
                          {tSidebar("productMapper.products")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-mapper-sizes",
                      icon: <GatewayOutlined />,
                      label: (
                        <Link href="/dashboard/product-mapper/sizes">
                          {tSidebar("productMapper.sizes")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-mapper-colors",
                      icon: <BgColorsOutlined />,
                      label: (
                        <Link href="/dashboard/product-mapper/colors">
                          {tSidebar("productMapper.colors")}
                        </Link>
                      ),
                    },
                    {
                      key: "product-mapper-customizations",
                      icon: <SettingOutlined />,
                      label: (
                        <Link href="/dashboard/product-mapper/customizations">
                          {tSidebar("productMapper.customizations")}
                        </Link>
                      ),
                    },
                  ],
                },
              ]
            : []),
          ...(hasStandardProductVariationCategory
            ? [
                {
                  key: "order",
                  icon: <ApartmentOutlined />,
                  label: tSidebar("order.title"),
                  children: [
                    {
                      key: "order-pool",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/pre-orders">
                          {tSidebar("order.preOrders")}
                        </Link>
                      ),
                    },
                    {
                      key: "order-pool-cancelled",
                      icon: <CloseCircleOutlined />,
                      label: (
                        <Link href="/dashboard/pre-orders/cancelled">
                          {tSidebar("order.orderPoolCancelled")}
                        </Link>
                      ),
                    },
                    {
                      key: "pending-orders",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/orders/pending">
                          {tSidebar("order.pending")}
                        </Link>
                      ),
                    },
                    {
                      key: "in-production-orders",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/orders/in-production">
                          {tSidebar("order.inProduction")}
                        </Link>
                      ),
                    },
                    {
                      key: "completed-orders",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/orders/completed">
                          {tSidebar("order.completed")}
                        </Link>
                      ),
                    },
                    {
                      key: "shipped-orders",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/orders/shipped">
                          {tSidebar("order.shipped")}
                        </Link>
                      ),
                    },
                    {
                      key: "refund-remake-orders",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/orders/refund-remake">
                          {tSidebar("order.refundRemake")}
                        </Link>
                      ),
                    },
                    {
                      key: "cancel-orders",
                      icon: <CloseCircleOutlined />,
                      label: (
                        <Link href="/dashboard/orders/cancel">
                          {tSidebar("orders.cancel")}
                        </Link>
                      ),
                    },
                  ],
                },
              ]
            : []),
          ...(hasTransferOrderCategory
            ? [
                {
                  key: "transfer-orders",
                  icon: <ShoppingCartOutlined />,
                  label: tSidebar("order.transferOrders"),
                  children: [
                    {
                      key: "transfer-order-pool",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders">
                          {tSidebar("order.transferOrderPool")}
                        </Link>
                      ),
                    },
                    {
                      key: "transfer-order-pool-cancelled",
                      icon: <CloseCircleOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/pool/cancelled">
                          {tSidebar("order.transferOrderPoolCancelled")}
                        </Link>
                      ),
                    },
                    {
                      key: "transfer-order-list",
                      icon: <ApartmentOutlined />,
                      label: tSidebar("order.transferOrdersList"),
                      children: transferOrderSubCategoryMenuItems.length
                        ? transferOrderSubCategoryMenuItems
                        : [
                            {
                              key: "transfer-order-list-default",
                              icon: <ApartmentOutlined />,
                              label: (
                                <Link href="/dashboard/transfer-orders/orders">
                                  {tSidebar("order.transferOrdersList")}
                                </Link>
                              ),
                            },
                          ],
                    },
                    {
                      key: "transfer-order-cancel",
                      icon: <CloseCircleOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/orders/cancel">
                          {tSidebar("orders.cancel")}
                        </Link>
                      ),
                    },
                    {
                      key: "transfer-order-production",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/orders/in-production">
                          {tSidebar("order.inProduction")}
                        </Link>
                      ),
                    },
                    {
                      key: "transfer-order-printed",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/orders/printed">
                          {tSidebar("order.transferPrintedOrder")}
                        </Link>
                      ),
                    },
                    {
                      key: "transfer-order-shipped",
                      icon: <ApartmentOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/orders/shipped">
                          {tSidebar("order.transferShippedOrder")}
                        </Link>
                      ),
                    },
                    ...(isCustomerAdmin
                      ? [
                          {
                            key: "transfer-order-refund-remake",
                            icon: <ApartmentOutlined />,
                            label: (
                              <Link href="/dashboard/transfer-orders/orders/refund-remake">
                                {tSidebar("order.refundRemake")}
                              </Link>
                            ),
                          },
                        ]
                      : []),
                  ],
                },
              ]
            : []),
        ]
      : []),
    ...(isCompanyAdmin || isCustomerAdmin
      ? [
          {
            key: "labels",
            icon: <TagsOutlined />,
            label: <Link href="/dashboard/labels">{tSidebar("labels")}</Link>,
          },
        ]
      : []),
    ...(showPartnerOrdersMenu || showCompanyOrdersMenu
      ? [
          {
            key: "orders-affiliated",
            icon: <ShoppingCartOutlined />,
            label: tSidebar("orders.title"),
            children: [
              {
                key: "orders-affiliated-production",
                icon: <ShoppingCartOutlined />,
                label: (
                  <Link href="/dashboard/orders/affiliated/production">
                    {tSidebar("order.inProduction")}
                  </Link>
                ),
              },
              {
                key: "orders-affiliated-completed",
                icon: <ShoppingCartOutlined />,
                label: (
                  <Link href="/dashboard/orders/affiliated/completed">
                    {tSidebar("order.completed")}
                  </Link>
                ),
              },
              {
                key: "orders-affiliated-shipped",
                icon: <ShoppingCartOutlined />,
                label: (
                  <Link href="/dashboard/orders/affiliated/shipped">
                    {tSidebar("order.shipped")}
                  </Link>
                ),
              },
              ...(isCompanyAdmin
                ? [
                    {
                      key: "orders-affiliated-refund-remake",
                      icon: <ShoppingCartOutlined />,
                      label: (
                        <Link href="/dashboard/orders/affiliated/refund-remake">
                          {tSidebar("order.refundRemake")}
                        </Link>
                      ),
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(showCompanyTransferOrdersMenu || showPartnerTransferOrdersMenu
      ? [
          {
            key: "transfer-orders-affiliated",
            icon: <ShoppingCartOutlined />,
            label: tSidebar("order.transferOrders"),
            children: [
              ...(showPartnerTransferOrdersMenu
                ? [
                    {
                      key: "transfer-orders-list",
                      icon: <ShoppingCartOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/orders">
                          {tSidebar("order.transferOrdersList")}
                        </Link>
                      ),
                    },
                  ]
                : []),
              {
                key: "transfer-orders-affiliated-production",
                icon: <ShoppingCartOutlined />,
                label: (
                  <Link href="/dashboard/transfer-orders/affiliated/production">
                    {tSidebar("order.inProduction")}
                  </Link>
                ),
              },
              ...(isCompanyAdmin
                ? [
                    {
                      key: "transfer-orders-affiliated-printed",
                      icon: <ShoppingCartOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/orders/printed">
                          {tSidebar("order.transferPrintedOrder")}
                        </Link>
                      ),
                    },
                    {
                      key: "transfer-orders-affiliated-shipped",
                      icon: <ShoppingCartOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/orders/shipped">
                          {tSidebar("order.transferShippedOrder")}
                        </Link>
                      ),
                    },
                    {
                      key: "transfer-orders-affiliated-refund-remake",
                      icon: <ShoppingCartOutlined />,
                      label: (
                        <Link href="/dashboard/transfer-orders/affiliated/refund-remake">
                          {tSidebar("order.refundRemake")}
                        </Link>
                      ),
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(isCompanyAdmin
      ? [
          companyAdminDivider,
          myCompanyMenuGroup,
        ]
      : []),
    ...(isPartnerAdmin
      ? [
          ...(hasStandardProductVariationCategory
            ? [
                {
                  key: "partner-product-variation",
                  icon: <AppstoreOutlined />,
                  label: tSidebar("productVariation.title"),
                  children: [
                    {
                      key: "partner-product-variation-prices",
                      icon: <DollarCircleOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/partner-prices">
                          {tSidebar("productVariation.partnerPrices")}
                        </Link>
                      ),
                    },
                    {
                      key: "partner-to-customer-product-variation-prices",
                      icon: <DollarCircleOutlined />,
                      label: (
                        <Link href="/dashboard/product-variation/partner-to-customer-prices">
                          {tSidebar("productVariation.partnerToCustomerPrices")}
                        </Link>
                      ),
                    },
                  ],
                },
              ]
            : []),
          customerMenuGroup,
        ]
      : []),
    ...(isSystemAdmin
      ? [
          {
            key: "company",
            icon: <ApartmentOutlined />,
            label: tSidebar("company.title"),
            children: [
              {
                key: "company-list",
                icon: <ApartmentOutlined />,
                label: (
                  <Link href="/dashboard/company">
                    {tSidebar("company.companies")}
                  </Link>
                ),
              },
              {
                key: "company-admins",
                icon: <TeamOutlined />,
                label: (
                  <Link href="/dashboard/company/admins">
                    {tSidebar("company.admins")}
                  </Link>
                ),
              },
              {
                key: "company-permissions",
                icon: <SettingOutlined />,
                label: (
                  <Link href="/dashboard/company/permissions">
                    {tSidebar("company.permissions")}
                  </Link>
                ),
              },
            ],
          },
          {
            key: "api-access",
            icon: <ApiOutlined />,
            label: <Link href="/dashboard/api-access">{tSidebar("apiAccess")}</Link>,
          },
        ]
      : []),
  ];

  const {
    selectedKey,
    ancestorKeys,
    exact,
    title,
    trail,
    parentKey,
    siblings,
  } = findActiveNavItem(
    items,
    // Their home page is the shipment list itself.
    isLabelServiceUser(user) && pathname === "/dashboard"
      ? "/dashboard/label-shipments"
      : pathname,
    searchParams,
  );
  const dispatch = useDispatch();
  const trailSignature = trail.join("\u0000");
  const siblingsSignature = JSON.stringify(siblings);

  useEffect(() => {
    dispatch(
      setActiveNav({
        title: exact ? title : "",
        trail: exact && trailSignature ? trailSignature.split("\u0000") : [],
        exact,
        selectedKey: exact ? selectedKey : null,
        parentKey: exact ? parentKey : null,
        siblings: exact ? JSON.parse(siblingsSignature) : [],
      }),
    );
  }, [
    dispatch,
    exact,
    title,
    trailSignature,
    selectedKey,
    parentKey,
    siblingsSignature,
  ]);
  // Menu items depend on the signed-in user, which only exists in the
  // browser; rendering the menu after mount avoids SSR/client id mismatches.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const ancestorSignature = ancestorKeys.join("|");
  const [openKeys, setOpenKeys] = useState(ancestorKeys);

  useEffect(() => {
    if (!ancestorSignature) return;
    const required = ancestorSignature.split("|");
    setOpenKeys((current) => Array.from(new Set([...current, ...required])));
  }, [ancestorSignature]);

  const userSummary = (
    <Link
      href="/dashboard/profile"
      onClick={onNavigate}
      aria-label={[userDisplayName, userEntityName, userRoleLabel]
        .filter(Boolean)
        .join(" - ")}
      className="ej-usercard flex min-w-0 items-center gap-2.5 p-2 text-inherit no-underline"
      style={{ justifyContent: isCollapsed ? "center" : "flex-start" }}
    >
      <Avatar
        size={36}
        className="ej-hex"
        src={user?.avatar_url || undefined}
        icon={!userInitials ? <UserOutlined /> : undefined}
        style={{
          flexShrink: 0,
          background: palette.orange500,
          color: palette.ink900,
          fontWeight: 700,
        }}
      >
        {!user?.avatar_url ? userInitials : null}
      </Avatar>
      {!isCollapsed ? (
        <div className="min-w-0 leading-tight">
          <div
            title={userDisplayName}
            className="truncate text-sm font-semibold text-white"
          >
            {userDisplayName}
          </div>
          {userEntityName ? (
            <div
              title={userEntityName}
              className="mt-0.5 truncate text-xs font-medium text-ink-100"
            >
              {userEntityName}
            </div>
          ) : null}
          <div
            title={userRoleLabel}
            className="mt-0.5 truncate text-xs text-ink-300"
          >
            {userRoleLabel}
          </div>
        </div>
      ) : null}
    </Link>
  );

  const content = (
    <div className="ej-sidenav flex h-full flex-col">
      <div className="ej-sidenav__brand flex h-[64px] shrink-0 items-center justify-center px-4">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          aria-label={tSidebar("dashboard")}
          className="flex items-center justify-center"
        >
          {isCollapsed ? (
            <Image src="/logo.png" alt="EasyJet" width={30} height={30} />
          ) : (
            // Sidebar-only lockup: same artwork as white_text_logo.png with the
            // wordmark enlarged to ~36% of the mark height (was ~23%).
            <Image
              src="/sidebar_logo.png"
              alt="EasyJet Connect"
              width={204}
              height={34}
              priority
            />
          )}
        </Link>
      </div>

      {mounted ? (
      <Menu
        className="sidebar-navigation"
        theme="dark"
        mode="inline"
        items={items}
        selectedKeys={selectedKey ? [selectedKey] : []}
        openKeys={isCollapsed ? undefined : openKeys}
        onOpenChange={setOpenKeys}
        onClick={onNavigate}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          padding: "10px 0",
          borderInlineEnd: 0,
        }}
      />
      ) : (
        <div className="flex-1" />
      )}
      <div
        className="shrink-0"
        style={{ padding: isCollapsed ? "10px 8px 12px" : "10px 12px 14px" }}
      >
        {isCollapsed ? (
          <Tooltip
            placement="right"
            title={
              <div>
                <div style={{ fontWeight: 600 }}>{userDisplayName}</div>
                {userEntityName ? (
                  <div style={{ opacity: 0.75, fontSize: 12 }}>
                    {userEntityName}
                  </div>
                ) : null}
                <div style={{ opacity: 0.75, fontSize: 12 }}>
                  {userRoleLabel}
                </div>
              </div>
            }
          >
            {userSummary}
          </Tooltip>
        ) : (
          userSummary
        )}
      </div>
    </div>
  );

  if (isDrawer) return content;

  return (
    <Sider
      collapsible
      collapsed={isCollapsed}
      trigger={null}
      width={SIDEBAR_WIDTH}
      collapsedWidth={SIDEBAR_COLLAPSED_WIDTH}
      style={{
        position: "sticky",
        top: 0,
        height: "100vh",
        background: palette.ink900,
      }}
    >
      {content}
    </Sider>
  );
}
