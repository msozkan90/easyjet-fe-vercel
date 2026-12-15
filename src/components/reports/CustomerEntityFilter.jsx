"use client";

import { useEffect, useMemo, useState } from "react";
import { App, Select, Tag } from "antd";
import { useCustomerFilterOptions } from "@/hooks/useCustomerFilterOptions";
import { useTranslations } from "@/i18n/use-translations";
import { PartnersAPI } from "@/utils/api";
import { normalizeListAndMeta } from "@/utils/normalizeListAndMeta";
import { ALL_ENTITIES_VALUE } from "./reportHelpers";

const PARTNER_PAGE_SIZE = 100;
const TYPE_COLORS = { customer: "blue", customer_group: "purple", partner: "gold" };

export default function CustomerEntityFilter({ value, onChange, style }) {
  const t = useTranslations("dashboard.orderReport");
  const tGroups = useTranslations("dashboard.customerGroups");
  const { message } = App.useApp();
  const { options: customers, loading: customersLoading } =
    useCustomerFilterOptions({ includePartnerCustomers: true });
  const [partners, setPartners] = useState([]);
  const [partnersLoading, setPartnersLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadPartners() {
      setPartnersLoading(true);
      try {
        const partners = [];
        for (let page = 1; !cancelled; page += 1) {
          const response = await PartnersAPI.list({
            pagination: { page, pageSize: PARTNER_PAGE_SIZE, orderBy: [{ field: "id", direction: "asc" }] },
          });
          const { list, total } = normalizeListAndMeta(response);
          partners.push(...list);
          if (!list.length || partners.length >= total) break;
        }
        if (!cancelled) setPartners(partners);
      } catch (error) {
        if (!cancelled) {
          message.error(error?.response?.data?.error?.message || t("messages.loadFiltersError"));
        }
      } finally {
        if (!cancelled) setPartnersLoading(false);
      }
    }

    void loadPartners();
    return () => { cancelled = true; };
  }, [message, t]);

  const options = useMemo(
    () => [
      ...customers,
      ...partners.map((partner) => ({
        value: `partner:${partner.id}`,
        label: partner.name || partner.id,
        type: "partner",
      })),
    ]
      .sort((left, right) =>
        left.label.localeCompare(right.label, undefined, { sensitivity: "base" }),
      )
      .map((option) => {
        const typeLabel = t(`filters.entityTypes.${option.type}`);
        return { ...option, typeLabel, searchText: `${option.label} ${typeLabel}` };
      }),
    [customers, partners, t],
  );
  const loading = customersLoading || partnersLoading;
  const selectAllLabel = t("filters.selectAllEntities");
  const label = tGroups("customerOrPartnerFilter");

  return (
    <Select
      aria-label={label}
      allowClear
      showSearch
      mode="multiple"
      value={value}
      onChange={(nextValues) => {
        if (nextValues.includes(ALL_ENTITIES_VALUE)) {
          const allSelected = options.every((option) => value.includes(option.value));
          onChange(allSelected ? [] : options.map((option) => option.value));
        } else {
          onChange(nextValues);
        }
      }}
      options={[
        {
          value: ALL_ENTITIES_VALUE,
          label: selectAllLabel,
          searchText: selectAllLabel,
          disabled: loading || !options.length,
        },
        ...options,
      ]}
      optionRender={({ data }) =>
        data.type ? (
          <div className="flex items-center justify-between gap-3">
            <span>{data.label}</span>
            <Tag color={TYPE_COLORS[data.type]}>{data.typeLabel}</Tag>
          </div>
        ) : (
          <strong>{data.label}</strong>
        )
      }
      loading={loading}
      placeholder={label}
      style={style}
      optionFilterProp="searchText"
      maxTagCount="responsive"
    />
  );
}
