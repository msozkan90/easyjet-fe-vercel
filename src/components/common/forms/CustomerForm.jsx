// src/components/companies/CustomerForm.jsx
"use client";

import Link from "next/link";
import { ShipStationAPI } from "@/utils/api";
import {
  Form,
  Input,
  Select,
  App as AntdApp,
  InputNumber,
  Alert,
  Switch,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useTranslations } from "@/i18n/use-translations";
import FormActions from "@/components/ui/FormActions";
import { useSubmitHandler } from "@/hooks/useSubmitHandler";

const TRANSFER_CATEGORIES = new Set(["transfer", "transfers"]);
const PRODUCTION_CATEGORIES = new Set(["apparel", "engraving", "print"]);

const normalizeCategoryName = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const isTransferCategoryName = (value) =>
  TRANSFER_CATEGORIES.has(normalizeCategoryName(value));

const isProductionCategoryName = (value) =>
  PRODUCTION_CATEGORIES.has(normalizeCategoryName(value));

export default function CustomerForm({
  initialValues,
  onFinish,
  onCancel,
  submitText,
  has_api_key = false,
  categories = [],
  showProductMultiplier = false,
  productMarkupLimit,
  showShipmentMultiplier = false,
  showIsMine = false,
  showEasyjetMultiplier = false,
  easyjetDefaultPercent,
  isLabelService = false,
  customerId,
  storeName,
  onDirtyChange,
}) {
  const [submitHandler, submitting] = useSubmitHandler(onFinish);
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm();
  const [storeList, setStoreList] = useState([]);
  const [storesLoaded, setStoresLoaded] = useState(false);
  const user = useSelector((s) => s.auth.user);
  const hasOwnKey = user?.entity?.has_own_key || false;

  const tCommonForms = useTranslations("forms.common");
  const tForm = useTranslations("forms.customer");
  const tStatus = useTranslations("common.status");
  const submitButtonLabel = submitText || tCommonForms("buttons.save");
  const selectedCategories = Form.useWatch("categories", form) || [];
  const isMine = Form.useWatch("is_mine", form) ?? initialValues?.is_mine;
  const selectedCategoryIds = useMemo(
    () => new Set(selectedCategories),
    [selectedCategories],
  );

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const selectedCategoryItems = useMemo(
    () => selectedCategories.map((id) => categoryById.get(id)).filter(Boolean),
    [categoryById, selectedCategories],
  );

  const hasTransferSelected = selectedCategoryItems.some((category) =>
    isTransferCategoryName(category?.name),
  );
  const hasProductionCategorySelected = selectedCategoryItems.some((category) =>
    isProductionCategoryName(category?.name),
  );

  const categoryOptions = useMemo(
    () =>
      categories.map((category) => {
        const isTransfer = isTransferCategoryName(category.name);
        const isProductionCategory = isProductionCategoryName(category.name);
        const isSelected = selectedCategoryIds.has(category.id);
        const disabled =
          !isSelected &&
          ((hasTransferSelected && isProductionCategory) ||
            (hasProductionCategorySelected && isTransfer));

        return {
          value: category.id,
          label: category.name,
          disabled,
        };
      }),
    [
      categories,
      hasProductionCategorySelected,
      hasTransferSelected,
      selectedCategoryIds,
    ],
  );

  const validateCategoryCombination = (_, value = []) => {
    const selectedItems = value
      .map((id) => normalizeCategoryName(categoryById.get(id)?.name))
      .filter(Boolean);
    const hasTransfer = selectedItems.some(isTransferCategoryName);
    const hasProductionCategory = selectedItems.some(isProductionCategoryName);

    if (hasTransfer && hasProductionCategory) {
      return Promise.reject(new Error(tForm("validation.categoryRestriction")));
    }

    return Promise.resolve();
  };

  const handleCategoryChange = (nextValues) => {
    const selectedItems = nextValues
      .map((id) => ({ id, category: categoryById.get(id) }))
      .filter((item) => item.category);

    const hasTransfer = selectedItems.some((item) =>
      isTransferCategoryName(item.category.name),
    );
    const hasProductionCategory = selectedItems.some((item) =>
      isProductionCategoryName(item.category.name),
    );

    if (hasTransfer && hasProductionCategory) {
      const lastSelectedId = nextValues[nextValues.length - 1];
      const lastSelectedCategory = categoryById.get(lastSelectedId);
      const lastIsTransfer = isTransferCategoryName(lastSelectedCategory?.name);
      const allowedValues = nextValues.filter((id) => {
        const category = categoryById.get(id);
        if (!category) return false;
        return lastIsTransfer
          ? !isProductionCategoryName(category.name)
          : !isTransferCategoryName(category.name);
      });

      form.setFieldsValue({ categories: allowedValues });
      form.setFields([{ name: "categories", errors: [] }]);
      return;
    }

    form.setFieldsValue({ categories: nextValues });
    form.setFields([{ name: "categories", errors: [] }]);
  };

  useEffect(() => {
    let alive = true;
    if (!hasOwnKey) return;
    (async () => {
      try {
        const resp = await ShipStationAPI.storeList();
        if (!alive) return;
        const payload = resp?.data ?? resp;
        const list =
          payload?.items ??
          payload?.data?.data ??
          payload?.data ??
          payload ??
          [];
        setStoreList(Array.isArray(list) ? list : []);
      } catch {
        if (alive) {
          message.error(tForm("messages.storeListLoadError"));
        }
      } finally {
        if (alive) setStoresLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [hasOwnKey, message, tForm]);

  const storeOptions = storeList.map((store) => {
    const owner = store.assigned_customer;
    const taken = owner && owner.id !== customerId;
    const label = [store.storeName, store.marketplaceName].filter(Boolean).join(" - ");
    return {
      value: String(store.storeId),
      label: taken ? tForm("info.storeTaken", { store: label, customer: owner.name }) : label,
      disabled: Boolean(taken),
    };
  });
  const currentStoreId = initialValues?.store_id;
  if (storeName && !storeOptions.some((option) => option.value === currentStoreId)) {
    storeOptions.push({ value: currentStoreId, label: storeName });
  }

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={initialValues}
      onFinish={submitHandler}
      onValuesChange={() => onDirtyChange?.(form.isFieldsTouched(true))}
    >
      <Form.Item
        name="name"
        label={tForm("labels.name")}
        rules={[
          {
            required: true,
            message: tCommonForms("validation.required", {
              field: tForm("labels.name"),
            }),
          },
        ]}
      >
        <Input placeholder={tForm("placeholders.name")} />
      </Form.Item>

      <Form.Item
        name="description"
        label={tForm("labels.description")}
        rules={[
          {
            required: true,
            message: tCommonForms("validation.required", {
              field: tForm("labels.description"),
            }),
          },
        ]}
      >
        <Input placeholder={tForm("placeholders.description")} />
      </Form.Item>

      {!isLabelService && (
        <Form.Item
          name="categories"
          label={tForm("labels.categories")}
          rules={[
            {
              required: true,
              message: tCommonForms("validation.multiRequired", {
                field: tForm("labels.categories"),
              }),
            },
            { validator: validateCategoryCombination },
          ]}
        >
          <Select
            placeholder={tForm("placeholders.categories")}
            mode="multiple"
            options={categoryOptions}
            onChange={handleCategoryChange}
            dropdownRender={(menu) => (
              <>
                <div className="p-2">
                  <Alert
                    type="info"
                    showIcon
                    message={tForm("info.categoryRestriction")}
                  />
                </div>
                {menu}
              </>
            )}
          />
        </Form.Item>
      )}

      {isLabelService && (has_api_key || !hasOwnKey) && (
        <Alert
          className="mb-6!"
          type="info"
          showIcon
          message={
            has_api_key
              ? tForm("info.ownStore", { store: storeName || currentStoreId || "-" })
              : tForm("info.connectShipStation")
          }
          action={
            has_api_key ? null : (
              <Link href="/dashboard/settings">{tForm("info.openSettings")}</Link>
            )
          }
        />
      )}

      {hasOwnKey && !has_api_key && (
        <Form.Item
          name="store_id"
          label={tForm("labels.store")}
          extra={isLabelService ? tForm("info.labelStore") : undefined}
          rules={[
            {
              message: tCommonForms("validation.storeRequired"),
            },
          ]}
        >
          <Select
            showSearch
            allowClear={isLabelService}
            optionFilterProp="label"
            filterOption={(input, option) =>
              option?.label?.toLowerCase().includes(input.toLowerCase())
            }
            options={storeOptions}
            loading={!storesLoaded}
            placeholder={tCommonForms("placeholders.selectStore")}
          />
        </Form.Item>
      )}

      {showShipmentMultiplier && (
        <Form.Item
          name="shipment_multiplier"
          label={tForm(
            showEasyjetMultiplier
              ? "labels.ownShipmentMultiplier"
              : "labels.shipmentMultiplier",
          )}
          tooltip={tForm(
            showEasyjetMultiplier
              ? "tooltips.ownShipmentMultiplier"
              : "tooltips.shipmentMultiplier",
          )}
        >
          <InputNumber
            style={{ width: "100%" }}
            min={0}
            step={0.1}
            placeholder={tForm("placeholders.shipmentMultiplier")}
          />
        </Form.Item>
      )}

      {showIsMine && (
        <Form.Item
          name="is_mine"
          label={tForm("labels.isMine")}
          tooltip={tForm("tooltips.isMine")}
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>
      )}

      {showEasyjetMultiplier && !isMine && (
        <Form.Item
          name="easyjet_shipment_multiplier"
          label={tForm("labels.easyjetShipmentMultiplier")}
          tooltip={tForm(
            isLabelService
              ? "tooltips.labelShipmentMultiplier"
              : "tooltips.easyjetShipmentMultiplier",
          )}
          extra={
            easyjetDefaultPercent === undefined
              ? undefined
              : tForm("info.easyjetDefault", { percent: easyjetDefaultPercent })
          }
          rules={[
            {
              required: isLabelService,
              message: tCommonForms("validation.required", {
                field: tForm("labels.easyjetShipmentMultiplier"),
              }),
            },
          ]}
        >
          <InputNumber
            style={{ width: "100%" }}
            min={0}
            step={0.1}
            placeholder={
              easyjetDefaultPercent === undefined
                ? tForm("placeholders.shipmentMultiplier")
                : tForm("placeholders.easyjetDefault", {
                    percent: easyjetDefaultPercent,
                  })
            }
          />
        </Form.Item>
      )}

      {showProductMultiplier && (
        <Form.Item
          name="product_multiplier"
          label={tForm("labels.productMultiplier")}
          tooltip={tForm("tooltips.productMultiplier")}
        >
          <InputNumber
            style={{ width: "100%" }}
            min={0}
            max={productMarkupLimit}
            step={0.1}
            placeholder={tForm("placeholders.productMultiplier")}
          />
        </Form.Item>
      )}

      <Form.Item
        name="status"
        label={tForm("labels.status")}
        rules={[
          {
            required: true,
            message: tCommonForms("validation.required", {
              field: tForm("labels.status"),
            }),
          },
        ]}
      >
        <Select
          placeholder={tCommonForms("placeholders.selectStatus")}
          options={[
            { value: "active", label: tStatus("active") },
            { value: "inactive", label: tStatus("inactive") },
          ]}
        />
      </Form.Item>

      <Form.Item className="mb-0">
        <FormActions
          submitText={submitButtonLabel}
          loading={submitting}
          onCancel={onCancel}
        />
      </Form.Item>
    </Form>
  );
}
