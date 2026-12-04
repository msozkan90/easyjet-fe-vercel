"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  App as AntdApp,
  Button,
  Card,
  Collapse,
  Input,
  InputNumber,
  Popover,
  Segmented,
  Select,
  Space,
  Switch,
} from "antd";
import { DeleteOutlined, FormatPainterOutlined, SearchOutlined } from "@ant-design/icons";
import RequireRole from "@/components/common/Access/RequireRole";
import PageHeader from "@/components/ui/PageHeader";
import { EmptyState, ErrorState } from "@/components/ui/StateView";
import { productKeys } from "@/components/pricing/PriceGrid";
import { PricePackagesAPI, ProductPackagesAPI } from "@/utils/api";
import { useTranslations } from "@/i18n/use-translations";

const unwrap = (resp) => resp?.data ?? resp;
const fmt = (value) => Number(value ?? 0).toLocaleString();
const keyOf = (productId, sizeId, colorId) => `${productId}:${sizeId}:${colorId}`;
const SAVE_CHUNK = 2000;
const MEASURES = ["length_in", "width_in", "height_in", "weight_oz"];
const EMPTY_SPEC = { package_type: "box", length_in: null, width_in: null, height_in: null, weight_oz: null };

const isSpec = (spec) =>
  Boolean(spec) &&
  ["flat", "box"].includes(spec.package_type) &&
  MEASURES.every((field) => Number(spec[field]) > 0);
const sameSpec = (a, b) =>
  (!a && !b) ||
  (Boolean(a) &&
    Boolean(b) &&
    a.package_type === b.package_type &&
    MEASURES.every((field) => Number(a[field]) === Number(b[field])));
const pickSpec = (row) => ({
  package_type: row.package_type,
  length_in: Number(row.length_in),
  width_in: Number(row.width_in),
  height_in: Number(row.height_in),
  weight_oz: Number(row.weight_oz),
});
const formatMeasure = (value) => Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });

/** Package type + dimensions (in) + weight (oz) inputs. */
function PackageFields({ value, onChange, t }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <span className="text-[12px] text-text-secondary">{t("fields.packageType")}</span>
        <Segmented
          value={value.package_type}
          onChange={(packageType) => onChange({ ...value, package_type: packageType })}
          options={[
            { value: "flat", label: t("types.flat") },
            { value: "box", label: t("types.box") },
          ]}
        />
      </div>
      {MEASURES.map((field) => (
        <div key={field} className="flex flex-col gap-1">
          <span className="text-[12px] text-text-secondary">{t(`fields.${field}`)}</span>
          <InputNumber
            min={0.01}
            max={10000}
            step={field === "weight_oz" ? 1 : 0.5}
            precision={2}
            value={value[field]}
            onChange={(next) => onChange({ ...value, [field]: next })}
            aria-label={t(`fields.${field}`)}
            style={{ width: 104 }}
          />
        </div>
      ))}
    </div>
  );
}

/** Package form behind a button; used for cell, row, column and product fills. */
function PackagePopover({ title, initial, onApply, onClear, t, children }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(EMPTY_SPEC);
  const valid = isSpec(value);
  const apply = () => {
    if (!valid) return;
    onApply(pickSpec(value));
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setValue(initial ? { ...initial } : EMPTY_SPEC);
        setOpen(next);
      }}
      trigger="click"
      title={title}
      content={
        <div className="flex max-w-[560px] flex-col gap-3">
          <PackageFields value={value} onChange={setValue} t={t} />
          <div className="flex justify-end gap-2">
            {onClear ? (
              <Button
                danger
                icon={<DeleteOutlined />}
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
              >
                {t("remove")}
              </Button>
            ) : null}
            <Button type="primary" disabled={!valid} onClick={apply}>
              {t("apply")}
            </Button>
          </div>
        </div>
      }
    >
      {children}
    </Popover>
  );
}

function SpecSummary({ spec, t }) {
  if (!spec) return <span className="text-text-secondary">{t("notDefined")}</span>;
  return (
    <span className="flex flex-col items-start leading-tight">
      <span className="font-medium">{spec.package_type === "flat" ? t("types.flat") : t("types.box")}</span>
      <span>
        {[spec.length_in, spec.width_in, spec.height_in].map(formatMeasure).join("×")} in ·{" "}
        {formatMeasure(spec.weight_oz)} oz
      </span>
    </span>
  );
}

function ProductMatrix({ product, specs, changedKeys, setSpec, fillKeys, t }) {
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1 text-[12px]">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-surface px-2 py-1.5 text-left font-medium text-text-secondary">
              {t("colorSize")}
            </th>
            {product.sizes.map((size) => (
              <th key={size.id} className="px-1 py-1.5 text-left font-medium text-text">
                <div className="flex items-center gap-1 whitespace-nowrap">
                  <span>{size.name}</span>
                  <PackagePopover
                    title={t("columnFill")}
                    t={t}
                    onApply={(spec) =>
                      fillKeys(product.colors.map((color) => keyOf(product.id, size.id, color.id)), spec)
                    }
                  >
                    <Button size="small" type="text" icon={<FormatPainterOutlined />} aria-label={t("columnFill")} />
                  </PackagePopover>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {product.colors.map((color) => (
            <tr key={color.id}>
              <td className="sticky left-0 z-10 bg-surface px-2 py-1">
                <div className="flex items-center gap-1 whitespace-nowrap text-[13px] text-text">
                  <span>{color.name}</span>
                  <PackagePopover
                    title={t("rowFill")}
                    t={t}
                    onApply={(spec) =>
                      fillKeys(product.sizes.map((size) => keyOf(product.id, size.id, color.id)), spec)
                    }
                  >
                    <Button size="small" type="text" icon={<FormatPainterOutlined />} aria-label={t("rowFill")} />
                  </PackagePopover>
                </div>
              </td>
              {product.sizes.map((size) => {
                const key = keyOf(product.id, size.id, color.id);
                const spec = specs[key];
                const changed = changedKeys.has(key);
                return (
                  <td key={size.id} className="p-0">
                    <PackagePopover
                      title={`${color.name} / ${size.name}`}
                      initial={spec}
                      t={t}
                      onApply={(next) => setSpec(key, next)}
                      onClear={spec ? () => setSpec(key, null) : undefined}
                    >
                      <button
                        type="button"
                        aria-label={`${product.name} ${color.name} ${size.name}`}
                        className={`flex h-12 w-36 cursor-pointer items-center rounded-md border border-solid px-2 text-left text-[11px] ${
                          changed
                            ? "border-warning bg-warning-bg text-text"
                            : spec
                              ? "border-line bg-surface text-text hover:border-line-strong"
                              : "border-line bg-subtle hover:border-line-strong"
                        }`}
                      >
                        <SpecSummary spec={spec} t={t} />
                      </button>
                    </PackagePopover>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Product × size × color package editor, laid out like the bulk price editor:
 * bulk fill, product search, "only missing" filter and one collapsible
 * color/size matrix per product. Changes are saved together.
 */
function PackageManager() {
  const { message, modal } = AntdApp.useApp();
  const t = useTranslations("dashboard.productPackages");
  const [variations, setVariations] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [original, setOriginal] = useState({});
  const [specs, setSpecs] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [bulkSpec, setBulkSpec] = useState(EMPTY_SPEC);
  const [bulkScope, setBulkScope] = useState("empty");

  const loadSpecs = useCallback(async () => {
    const next = {};
    for (const row of unwrap(await ProductPackagesAPI.list())?.items ?? []) {
      next[keyOf(row.product_id, row.size_id, row.color_id)] = pickSpec(row);
    }
    setOriginal(next);
    setSpecs(next);
  }, []);

  useEffect(() => {
    Promise.all([PricePackagesAPI.variations().then((resp) => setVariations(unwrap(resp))), loadSpecs()])
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, [loadSpecs]);

  const products = useMemo(() => variations?.products ?? [], [variations]);

  // Cells whose value differs from what the server returned (added, edited or cleared).
  const changedKeys = useMemo(() => {
    const keys = new Set();
    for (const key of new Set([...Object.keys(specs), ...Object.keys(original)])) {
      if (!sameSpec(specs[key], original[key])) keys.add(key);
    }
    return keys;
  }, [specs, original]);
  const dirty = changedKeys.size > 0;

  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const setSpec = useCallback((key, spec) => {
    setSpecs((prev) => {
      const next = { ...prev };
      if (spec) next[key] = spec;
      else delete next[key];
      return next;
    });
  }, []);

  const fillKeys = useCallback((keys, spec, onlyEmpty = false) => {
    setSpecs((prev) => {
      const next = { ...prev };
      for (const key of keys) {
        if (onlyEmpty && next[key]) continue;
        if (spec) next[key] = spec;
        else delete next[key];
      }
      return next;
    });
  }, []);

  const coverageOf = useCallback(
    (product) => productKeys(product).filter((key) => specs[key]).length,
    [specs],
  );
  const definedTotal = useMemo(
    () => products.reduce((sum, product) => sum + coverageOf(product), 0),
    [products, coverageOf],
  );

  const visibleProducts = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return products.filter((product) => {
      if (needle && !product.name.toLocaleLowerCase().includes(needle)) return false;
      if (onlyIncomplete) return coverageOf(product) < product.sizes.length * product.colors.length;
      return true;
    });
  }, [products, search, onlyIncomplete, coverageOf]);

  const applyBulk = () => {
    if (!isSpec(bulkSpec)) {
      message.warning(t("valuesRequired"));
      return;
    }
    // Bulk fill follows the search/filter so a product group can be defined at once.
    fillKeys(visibleProducts.flatMap(productKeys), pickSpec(bulkSpec), bulkScope === "empty");
  };

  const onSave = async () => {
    const changes = [...changedKeys].map((key) => {
      const [product_id, size_id, color_id] = key.split(":");
      return { product_id, size_id, color_id, package: specs[key] ?? null };
    });
    setSaving(true);
    // The API takes at most 5000 changes per call; a bulk fill of every variation is sent in parts.
    // Each saved part becomes the new baseline, so after a failure only the unsaved changes remain.
    let saved = 0;
    let removed = 0;
    let baseline = original;
    try {
      for (let i = 0; i < changes.length; i += SAVE_CHUNK) {
        const part = changes.slice(i, i + SAVE_CHUNK);
        const result = unwrap(await ProductPackagesAPI.save({ changes: part }));
        saved += result?.saved ?? 0;
        removed += result?.removed ?? 0;
        baseline = { ...baseline };
        for (const { product_id, size_id, color_id, package: spec } of part) {
          const key = keyOf(product_id, size_id, color_id);
          if (spec) baseline[key] = spec;
          else delete baseline[key];
        }
        setOriginal(baseline);
      }
      message.success(t("saved", { saved, removed }));
    } catch (err) {
      message.error(err?.response?.data?.error?.message || t("saveError"));
    } finally {
      setSaving(false);
    }
  };

  const discard = () =>
    modal.confirm({
      title: t("discardTitle", { count: changedKeys.size }),
      okText: t("discardOk"),
      cancelText: t("keepEditing"),
      okButtonProps: { danger: true },
      onOk: () => setSpecs(original),
    });

  const header = (
    <PageHeader
      breadcrumb={[
        { title: t("breadcrumb"), href: "/dashboard/product-variation/products" },
        { title: t("title") },
      ]}
      title={t("title")}
      description={t("description")}
    />
  );

  if (loadError) {
    return (
      <>
        {header}
        <Card>
          <ErrorState description={t("loadError")} onRetry={() => window.location.reload()} />
        </Card>
      </>
    );
  }

  const collapseItems = visibleProducts.map((product) => {
    const keys = productKeys(product);
    const total = keys.length;
    const defined = coverageOf(product);
    const changed = keys.filter((key) => changedKeys.has(key)).length;
    return {
      key: product.id,
      label: (
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-text">{product.name}</span>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              defined === total
                ? "bg-success-bg text-success"
                : defined
                  ? "bg-warning-bg text-warning"
                  : "bg-subtle text-text-secondary"
            }`}
          >
            {t("productCoverage", { defined, total })}
          </span>
          {changed ? (
            <span className="shrink-0 text-[11px] text-warning">{t("productChanged", { count: changed })}</span>
          ) : null}
        </div>
      ),
      extra: (
        // Keep header clicks on these controls from toggling the panel.
        <div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
          <PackagePopover title={t("productFill")} t={t} onApply={(spec) => fillKeys(keys, spec)}>
            <Button size="small" icon={<FormatPainterOutlined />}>
              {t("productFill")}
            </Button>
          </PackagePopover>
          <Button size="small" type="text" disabled={!defined} onClick={() => fillKeys(keys, null)}>
            {t("clearProduct")}
          </Button>
        </div>
      ),
      children: (
        <ProductMatrix
          product={product}
          specs={specs}
          changedKeys={changedKeys}
          setSpec={setSpec}
          fillKeys={fillKeys}
          t={t}
        />
      ),
    };
  });

  return (
    <>
      {header}
      <Card loading={loading} styles={{ body: { paddingBottom: 0 } }}>
        <div className="mb-4 flex flex-col gap-1">
          <span className="text-[13px] text-text-secondary">
            {t("coverage", { defined: fmt(definedTotal), total: fmt(variations?.total_variations) })}
            {" · "}
            {t("typeHint")}
          </span>
        </div>

        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-text">{t("bulkTitle")}</span>
            <div className="flex flex-wrap items-end gap-2">
              <PackageFields value={bulkSpec} onChange={setBulkSpec} t={t} />
              <Space.Compact>
                <Select
                  value={bulkScope}
                  onChange={setBulkScope}
                  style={{ width: 190 }}
                  options={[
                    { value: "empty", label: t("scopeEmpty") },
                    { value: "all", label: t("scopeAll") },
                  ]}
                />
                <Button type="primary" onClick={applyBulk}>
                  {t("apply")}
                </Button>
              </Space.Compact>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-[13px] text-text-secondary">
              <Switch size="small" checked={onlyIncomplete} onChange={setOnlyIncomplete} />
              {t("onlyIncomplete")}
            </label>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder={t("searchProduct")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              style={{ width: 240 }}
            />
          </div>
        </div>

        {!products.length ? (
          <EmptyState compact description={t("noVariations")} />
        ) : collapseItems.length ? (
          <Collapse destroyOnHidden items={collapseItems} />
        ) : (
          <EmptyState compact description={t("noMatch")} />
        )}

        <div className="sticky bottom-0 z-20 -mx-6 mt-4 flex flex-wrap items-center justify-between gap-3 border-0 border-t border-solid border-line bg-surface px-6 py-3">
          <span className={`text-[13px] ${dirty ? "text-warning" : "text-text-secondary"}`}>
            {dirty ? t("changes", { count: changedKeys.size }) : null}
          </span>
          <div className="flex gap-2">
            <Button disabled={!dirty || saving} onClick={discard}>
              {t("discard")}
            </Button>
            <Button type="primary" disabled={!dirty} loading={saving} onClick={onSave}>
              {t("save")}
            </Button>
          </div>
        </div>
      </Card>
    </>
  );
}

export default function VariationPackagesEditor() {
  return (
    <RequireRole anyOfRoles={["companyAdmin"]}>
      <PackageManager />
    </RequireRole>
  );
}
