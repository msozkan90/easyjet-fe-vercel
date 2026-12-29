"use client";

import { mapCustomerFilter, useCustomerFilterOptions } from "@/hooks/useCustomerFilterOptions";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import moment from "moment";
import { Space, Tag, Button, Modal, App as AntdApp } from "antd";
import { PlusOutlined, EditOutlined, DeleteOutlined, GoldOutlined, DollarOutlined } from "@ant-design/icons";
import RequireRole from "@/components/common/Access/RequireRole";
import CrudTable from "@/components/common/table/CrudTable";
import { PricePackagesAPI, CustomersAPI, CategoriesAPI } from "@/utils/api";
import { normalizeListAndMeta } from "@/utils/normalizeListAndMeta";
import CustomerForm from "@/components/common/forms/CustomerForm";
import { useUnsavedChangesPrompt } from "@/hooks/useUnsavedChangesPrompt";
import { makeListRequest } from "@/utils/listPayload";
import { useTranslations } from "@/i18n/use-translations";
import { useSelector } from "react-redux";
import {
  percentToMultiplier,
  multiplierToPercent,
  getPrimaryProductMultiplier,
  getPrimaryShipmentMultiplier,
} from "@/utils/multiplier";
import StatusTag from "@/components/ui/StatusTag";
import Link from "next/link";
import RowActions from "@/components/ui/RowActions";
import CustomerGroupsModal from "@/components/customers/CustomerGroupsModal";
import AssignPricePackageModal from "@/components/price-package/AssignPricePackageModal";

export default function CustomersPage() {
  const { message } = AntdApp.useApp();
  const tableRef = useRef(null);
  const t = useTranslations("dashboard.customer");
  const user = useSelector((s) => s.auth.user);
  const isPartnerEntity = user?.entity?.entity_type === "partner";
  const isLabelService = Boolean(user?.entity?.is_label_service);
  const hasShipmentMarkup = Boolean(user?.entity?.is_shipstation_shipping_owner);
  const isMineControlEnabled = Boolean(
    user?.entity?.permissions?.IS_MINE_CONTROL,
  );
  // EasyJet's own companies price EasyJet labels per customer, apart from the ShipStation markup.
  const hasEasyjetMarkup =
    isMineControlEnabled && user?.entity?.entity_type === "company";
  const easyjetDefaultPercent = multiplierToPercent(
    user?.entity?.easyjet_default_multiplier,
  );
  const productMarkupLimit = isPartnerEntity
    ? multiplierToPercent(user?.entity?.product_markup_limit)
    : undefined;

  const tGroups = useTranslations("dashboard.customerGroups");
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [groupRevision, setGroupRevision] = useState(0);
  const { options: customerFilterOptions } = useCustomerFilterOptions({
    enabled: (user?.roles || []).some((role) => ["companyadmin", "partneradmin"].includes(role)),
    revision: groupRevision,
  });
  const [open, setOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [categories, setCategories] = useState([]);
  const [formDirty, setFormDirty] = useState(false);
  const tPackage = useTranslations("dashboard.pricePackage");
  const tPrices = useTranslations("dashboard.priceManager");
  const isCompanyAdmin = (user?.roles || []).includes("companyadmin");
  const [hasPricePackages, setHasPricePackages] = useState(false);
  const [packageTarget, setPackageTarget] = useState(null);
  const [packageModalOpen, setPackageModalOpen] = useState(false);
  const [packageIntro, setPackageIntro] = useState(null);

  useEffect(() => {
    if (!isCompanyAdmin) return undefined;
    let alive = true;
    PricePackagesAPI.list()
      .then((resp) => {
        if (alive) setHasPricePackages(Boolean((resp?.data ?? resp)?.items?.length));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isCompanyAdmin]);

  const openPackageModal = useCallback((target, intro = null) => {
    setPackageTarget(target);
    setPackageIntro(intro);
    setPackageModalOpen(true);
  }, []);
  const { confirmIfDirty, unsavedChangesModalContextHolder } =
    useUnsavedChangesPrompt();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const resp = await CategoriesAPI.list();
        if (!alive) return;
        const payload = resp?.data ?? resp;
        const list =
          payload?.items ??
          payload?.data?.data ??
          payload?.data ??
          payload ??
          [];
        setCategories(Array.isArray(list) ? list : []);
      } catch {
        if (alive) {
          message.error(t("messages.loadCategoriesError"));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [message, t]);

  const request = makeListRequest(
    CustomersAPI.list,
    {
      defaultSort: [{ field: "created_at", direction: "desc" }],
      filterTransform: mapCustomerFilter,
      numericArrayKeys: ["customer_categories"],
      fixedFilters: {},
    },
    normalizeListAndMeta,
  );

  const onDelete = useCallback(
    async (id) => {
      try {
        await CustomersAPI.remove(id);
        message.success(t("messages.deleteSuccess"));
        tableRef.current?.reload();
      } catch {
        message.error(t("messages.deleteError"));
      }
    },
    [message, t],
  );

  const columns = useMemo(
    () => [
      {
        title: t("columns.name"),
        dataIndex: "name",
        sorter: true,
        filter: { type: "text", placeholder: t("filters.searchName") },
      },
      {
        title: tGroups("groupFilter"),
        key: "customer_id",
        filter: { type: "select", placeholder: tGroups("customerFilter"), options: customerFilterOptions },
        render: (_, row) => row.customer_group?.name || "—",
      },
      {
        title: t("columns.description"),
        dataIndex: "description",
        width: 200,
        sorter: true,
        filter: { type: "text", placeholder: t("filters.searchDescription") },
      },
      // Label service customers have a store instead of product categories.
      isLabelService ? {
        title: t("columns.store"),
        dataIndex: "store_id",
        width: 220,
        render: (value, record) =>
          value ? (
            <div>
              <div>{record.store_name || value}</div>
              <div className="text-xs text-text-secondary">
                {t(record.has_api_key ? "store.own" : "store.company")}
              </div>
            </div>
          ) : (
            t("common.none")
          ),
      } : {
        title: t("columns.categories"),
        dataIndex: "customer_categories",
        width: 260,
        filter: {
          type: "multi",
          placeholder: t("filters.selectCategories"),
          options: categories.map((c) => ({ value: c.id, label: c.name })),
          width: 260,
        },
        render: (cats) =>
          Array.isArray(cats) && cats.length ? (
            <Space wrap>
              {cats.map((c) => (
                <Tag key={c.id}>{c.name}</Tag>
              ))}
            </Space>
          ) : (
            t("common.none")
          ),
      },

      hasShipmentMarkup
        ? {
            title: t(
              hasEasyjetMarkup
                ? "columns.ownShipmentMultiplier"
                : "columns.shipmentMultiplier",
            ),
            dataIndex: "shipment_multiplier",
            width: 180,
            render: (_, record) => {
              const fallback = getPrimaryShipmentMultiplier(record);
              if (fallback !== undefined) {
                const percent = multiplierToPercent(fallback);
                return typeof percent === "number" ? `%${percent}` : fallback;
              }
              return t("common.none");
            },
          }
        : {},

      hasEasyjetMarkup
        ? {
            title: t("columns.easyjetShipmentMultiplier"),
            dataIndex: "easyjet_shipment_multiplier",
            width: 200,
            render: (value, record) => {
              // Partner customers keep the partner's own terms.
              if (record.partner) return t("common.none");
              if (record.is_mine) return t("easyjetMarkup.exempt");
              const percent = multiplierToPercent(value);
              if (percent !== undefined) return `%${percent}`;
              return easyjetDefaultPercent === undefined
                ? t("easyjetMarkup.notSet")
                : t("easyjetMarkup.default", { percent: easyjetDefaultPercent });
            },
          }
        : {},

      isPartnerEntity
        ? {
            title: t("columns.productMultiplier"),
            dataIndex: "product_multiplier",
            width: 200,
            render: (_, record) => {
              const fallback = getPrimaryProductMultiplier(record);
              if (fallback !== undefined) {
                const percent = multiplierToPercent(fallback);
                return typeof percent === "number" ? `%${percent}` : fallback;
              }
              return t("common.none");
            },
          }
        : {},

      isMineControlEnabled
        ? {
            title: t("columns.isMine"),
            dataIndex: "is_mine",
            width: 130,
            render: (value) => (
              <Tag color={value ? "green" : "default"}>
                {value ? t("common.yes") : t("common.no")}
              </Tag>
            ),
          }
        : {},

      {
        title: t("columns.createdAt"),
        dataIndex: "created_at",
        width: 180,
        sorter: true,
        render: (value) => moment(value).format("LLL"),
      },
      {
        title: t("columns.status"),
        dataIndex: "status",
        width: 140,
        sorter: true,
        filter: {
          type: "select",
          options: [
            { value: "active", label: t("status.active") },
            { value: "inactive", label: t("status.inactive") },
          ],
          placeholder: t("filters.selectStatus"),
          width: 220,
        },
        render: (value) =>
          value === "active" ? (
            <StatusTag status="active">{t("status.active")}</StatusTag>
          ) : (
            <StatusTag status="inactive">{t("status.inactive")}</StatusTag>
          ),
      },
      {
        title: t("columns.actions"),
        key: "actions",
        width: 96,
        render: (_, record) => (
          <RowActions
            actions={[
              {
                key: "edit",
                iconOnly: true,
                icon: <EditOutlined />,
                label: t("actions.edit"),
                onClick: () => {
                  setEditingRow(record);
                  setOpen(true);
                },
              },
            ]}
            menuItems={[
              isCompanyAdmin && !record.partner_id && {
                key: "edit-prices",
                icon: <DollarOutlined />,
                label: (
                  <Link href={`/dashboard/product-variation/prices?customer=${record.id}`}>
                    {tPrices("editPrices")}
                  </Link>
                ),
              },
              isCompanyAdmin && !record.partner_id && {
                key: "price-package",
                icon: <GoldOutlined />,
                label: tPackage("actions.assign"),
                onClick: () =>
                  openPackageModal({
                    type: "customer",
                    id: record.id,
                    name: record.name,
                  }),
              },
              {
                key: "delete",
                icon: <DeleteOutlined />,
                danger: true,
                label: t("actions.delete"),
                confirm: {
                  title: t("actions.confirmDeleteTitle"),
                  okText: t("actions.confirmDeleteOk"),
                },
                onClick: () => onDelete(record.id),
              },
            ]}
          />
        ),
      },
    ],
    [
      customerFilterOptions,
      tGroups,
      categories,
      isMineControlEnabled,
      isPartnerEntity,
      isLabelService,
      hasShipmentMarkup,
      hasEasyjetMarkup,
      easyjetDefaultPercent,
      isCompanyAdmin,
      onDelete,
      openPackageModal,
      t,
      tPackage,
      tPrices,
    ],
  );

  const buildPayload = (values) => {
    const payload = { ...values };

    if (isPartnerEntity) {
      const normalizedProductMultiplier = percentToMultiplier(
        values?.product_multiplier,
      );
      delete payload.product_multiplier;
      if (normalizedProductMultiplier !== undefined) {
        payload.product_multiplier = normalizedProductMultiplier;
      }
    } else {
      delete payload.product_multiplier;
    }

    if (hasShipmentMarkup) {
      const normalizedShipmentMultiplier = percentToMultiplier(
        values?.shipment_multiplier,
      );
      delete payload.shipment_multiplier;

      if (normalizedShipmentMultiplier !== undefined) {
        payload.shipment_multiplier = normalizedShipmentMultiplier;
      } else {
        delete payload.shipment_multipliers;
      }
    } else {
      delete payload.shipment_multiplier;
      delete payload.shipment_multipliers;
    }

    if (isMineControlEnabled) {
      payload.is_mine = Boolean(values?.is_mine);
    } else {
      delete payload.is_mine;
    }

    // A cleared field is left out of JSON; null is what takes the store away.
    if (isLabelService && "store_id" in payload) payload.store_id ??= null;

    delete payload.easyjet_shipment_multiplier;
    // An exempt customer keeps the stored rate for when the exemption is removed.
    if (hasEasyjetMarkup && !editingRow?.partner && !payload.is_mine) {
      payload.easyjet_shipment_multiplier =
        percentToMultiplier(values?.easyjet_shipment_multiplier) ?? null;
    }

    return payload;
  };

  const onSubmit = async (values) => {
    const payload = buildPayload(values);
    try {
      if (editingRow) {
        await CustomersAPI.update(editingRow.id, payload);
        message.success(t("messages.updateSuccess"));
        setFormDirty(false);
        setOpen(false);
        setEditingRow(null);
        tableRef.current?.reload();
      } else {
        const createdResp = await CustomersAPI.create(payload);
        const created = createdResp?.data ?? createdResp;
        message.success(t("messages.createSuccess"));
        if (isCompanyAdmin && !isLabelService && hasPricePackages && created?.id && !created?.partner_id) {
          openPackageModal(
            { type: "customer", id: created.id, name: created.name },
            tPackage("assign.afterCreate", { name: created.name }),
          );
        }
        setFormDirty(false);
        setOpen(false);
        tableRef.current?.setPage(1);
        tableRef.current?.reload();
      }
    } catch (error) {
      message.error(
        error?.response?.data?.error?.message || t("messages.operationFailed"),
      );
    }
  };

  return (
    <RequireRole anyOfRoles={["companyAdmin", "partnerAdmin"]}>
      {unsavedChangesModalContextHolder}
      <CrudTable
        ref={tableRef}
        columns={columns}
        request={request}
        initialPageSize={10}
        initialFilters={{
          name: "",
          description: "",
          status: undefined,
          customer_categories: [],
        }}
        toolbarRight={
          <Space>
            <Button onClick={() => setGroupsOpen(true)}>{tGroups("manage")}</Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setFormDirty(false);
                setEditingRow(null);
                setOpen(true);
              }}
            >
              {t("actions.new")}
            </Button>
          </Space>
        }
        tableProps={{
          locale: { emptyText: t("table.noData") },
          scroll: { x: true },
        }}
      />

      <Modal
        title={
          editingRow
            ? t("modal.editTitle", { name: editingRow?.name || "" })
            : t("modal.createTitle")
        }
        open={open}
        onCancel={() =>
          confirmIfDirty({
            isDirty: formDirty,
            onDiscard: () => {
              setFormDirty(false);
              setOpen(false);
              setEditingRow(null);
            },
          })
        }
        footer={null}
        destroyOnHidden
      >
        <div onChangeCapture={() => setFormDirty(true)}>
          <CustomerForm
            onCancel={() =>
              confirmIfDirty({
                isDirty: formDirty,
                onDiscard: () => {
                  setFormDirty(false);
                  setOpen(false);
                  setEditingRow(null);
                },
              })
            }
            onFinish={onSubmit}
            submitText={
              editingRow ? t("modal.submitUpdate") : t("modal.submitCreate")
            }
            categories={categories}
            has_api_key={editingRow?.has_api_key}
            initialValues={
              editingRow
                ? {
                    name: editingRow?.name,
                    description: editingRow?.description,
                    categories: (editingRow?.customer_categories || []).map(
                      (c) => c.id,
                    ),
                    status: editingRow?.status,
                    store_id: editingRow?.store_id,
                    ...(isMineControlEnabled
                      ? { is_mine: Boolean(editingRow?.is_mine) }
                      : {}),
                    ...(isPartnerEntity
                      ? {
                          product_multiplier: multiplierToPercent(
                            getPrimaryProductMultiplier(editingRow),
                          ),
                        }
                      : {}),
                    ...(hasShipmentMarkup
                      ? {
                          shipment_multiplier: multiplierToPercent(
                            getPrimaryShipmentMultiplier(editingRow),
                          ),
                        }
                      : {}),
                    ...(hasEasyjetMarkup
                      ? {
                          easyjet_shipment_multiplier: multiplierToPercent(
                            editingRow?.easyjet_shipment_multiplier,
                          ),
                        }
                      : {}),
                  }
                : {
                    status: "active",
                    ...(isPartnerEntity ? { product_multiplier: 0 } : {}),
                    ...(hasShipmentMarkup ? { shipment_multiplier: 0 } : {}),
                    ...(isMineControlEnabled ? { is_mine: false } : {}),
                  }
            }
            showProductMultiplier={isPartnerEntity}
            productMarkupLimit={productMarkupLimit}
            showShipmentMultiplier={hasShipmentMarkup}
            showEasyjetMultiplier={hasEasyjetMarkup && !editingRow?.partner}
            easyjetDefaultPercent={easyjetDefaultPercent}
            isLabelService={isLabelService}
            customerId={editingRow?.id}
            storeName={editingRow?.store_name}
            showIsMine={isMineControlEnabled}
          />
        </div>
      </Modal>
      {groupsOpen && (
        <CustomerGroupsModal
          onClose={() => setGroupsOpen(false)}
          onChanged={() => {
            setGroupsOpen(false);
            setGroupRevision((value) => value + 1);
            tableRef.current?.reload();
          }}
        />
      )}
      <AssignPricePackageModal
        open={packageModalOpen}
        target={packageTarget}
        intro={packageIntro}
        onClose={() => setPackageModalOpen(false)}
      />
    </RequireRole>
  );
}
