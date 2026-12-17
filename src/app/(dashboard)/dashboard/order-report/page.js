"use client";

import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dayjs from "dayjs";
import {
  App as AntdApp,
  Button,
  Card,
  Col,
  DatePicker,
  Drawer,
  Empty,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Typography,
} from "antd";
import {
  EyeOutlined,
  FunctionOutlined,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import RequireRole from "@/components/common/Access/RequireRole";
import { useSelector } from "react-redux";
import {
  CategoriesAPI,
  OrdersAPI,
} from "@/utils/api";
import { useLocaleInfo, useTranslations } from "@/i18n/use-translations";
import { getBlobErrorMessage, saveBlobAsFile } from "@/utils/apiHelpers";
import CustomerEntityFilter from "@/components/reports/CustomerEntityFilter";
import ReportExportButton from "@/components/reports/ReportExportButton";
import PageHeader from "@/components/ui/PageHeader";
import StatCard from "@/components/ui/StatCard";
import { formatMoney as formatMoneyShared } from "@/utils/formatMoney";
import { SelectFilterDropdown } from "@/components/common/table/CrudTable";
import { useProductVariantFilterOptions } from "@/hooks/useProductVariantFilterOptions";
import { resetProductVariantFilters } from "@/utils/productVariantFilters.mjs";
import TextColumnFilter from "@/components/reports/TextColumnFilter";
import {
  createDefaultRange,
  extractPayload,
  formatCount,
  getCustomerEntityIds,
  getTextValue,
  isTransferCategory,
  normalizeCategoryList,
} from "@/components/reports/reportHelpers";

const DETAIL_VARIANT_FIELDS = [
  { key: "size", table: "product_size", valueField: "id", multiple: true },
  { key: "color", table: "product_color", valueField: "id", multiple: true },
];
const DETAIL_VARIANT_CONFIG = { parent: "product", children: DETAIL_VARIANT_FIELDS };
const { RangePicker } = DatePicker;
const { Text } = Typography;

const ORDER_STATUS_KEYS = [
  "newOrder",
  "processing",
  "pdf",
  "designFlaw",
  "completed",
  "downloaded",
  "printed",
  "shipped",
  "waitingForDesign",
  "cancel",
  "refund",
  "remake",
];

const createDefaultFilters = () => ({
  entity_ids: [],
  category_id: undefined,
  sub_category_id: undefined,
  order_status: [],
  date_range: createDefaultRange(),
});

const formatMoney = (value) => formatMoneyShared(Number(value || 0));

const buildReportPayload = (filters) => {
  const [from, to] = filters?.date_range || [];
  const { customerIds, customerGroupIds, partnerIds } = getCustomerEntityIds(filters?.entity_ids);

  return {
    customer_ids: customerIds,
    customer_group_ids: customerGroupIds,
    partner_ids: partnerIds,
    category_id: filters?.category_id || undefined,
    sub_category_id: filters?.sub_category_id || undefined,
    order_status:
      Array.isArray(filters?.order_status) && filters.order_status.length
        ? filters.order_status
        : undefined,
    date_from: from?.startOf("day").toISOString(),
    date_to: to?.endOf("day").toISOString(),
  };
};

export default function OrderReportPage() {
  const user = useSelector((state) => state.auth.user);
  const isCustomerAdmin = user?.roles?.includes("customeradmin");
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.orderReport");
  const tGroups = useTranslations("dashboard.customerGroups");
  const tOrders = useTranslations("dashboard.orders");
  const tActions = useTranslations("common.actions");
  const { locale } = useLocaleInfo();

  const [filters, setFilters] = useState(() => createDefaultFilters());
  const [reportData, setReportData] = useState({
    summary: {
      total_orders: 0,
      total_items: 0,
      total_revenue: 0,
      total_days: 0,
    },
    daily_rows: [],
    applied_range: null,
  });
  const [loading, setLoading] = useState(true);
  const [appliedPayload, setAppliedPayload] = useState(null);
  const [exportLoading, setExportLoading] = useState(false);
  const reportRequest = useRef(0);
  const [filterOptionsLoading, setFilterOptionsLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailFilters, setDetailFilters] = useState({
    product: [],
    size: [],
    color: [],
  });
  const deferredDailyRows = useDeferredValue(reportData.daily_rows);

  const loadFilterOptions = useCallback(async () => {
    setFilterOptionsLoading(true);
    try {
      const categoriesResp = await CategoriesAPI.listWithSubCategories();
      setCategories(
        normalizeCategoryList(categoriesResp).filter(
          (category) => !isTransferCategory(category),
        ),
      );
    } catch (error) {
      message.error(
        error?.response?.data?.error?.message || t("messages.loadFiltersError"),
      );
    } finally {
      setFilterOptionsLoading(false);
    }
  }, [message, t]);

  const fetchReport = useCallback(
    async (nextFilters) => {
      const request = ++reportRequest.current;
      setLoading(true);
      try {
        const payload = buildReportPayload(nextFilters);
        const response = await OrdersAPI.report(payload);
        if (request === reportRequest.current) startTransition(() => {
          setReportData(extractPayload(response));
          setAppliedPayload(payload);
        });
      } catch (error) {
        if (request === reportRequest.current) message.error(
          error?.response?.data?.error?.message || t("messages.loadReportError"),
        );
      } finally {
        if (request === reportRequest.current) setLoading(false);
      }
    },
    [message, t],
  );

  useEffect(() => {
    if (!user) return;
    loadFilterOptions();
  }, [loadFilterOptions, user]);

  useEffect(() => {
    if (!user) return;
    fetchReport(createDefaultFilters());
  }, [fetchReport, user]);

  const categoryOptions = useMemo(
    () =>
      categories.map((category) => ({
        value: category.id,
        label: category.name || category.id,
      })),
    [categories],
  );

  const subCategoryOptions = useMemo(() => {
    const selectedCategory = categories.find(
      (category) => category.id === filters.category_id,
    );

    return (selectedCategory?.sub_categories || [])
      .map((subCategory) => ({
        value: subCategory.id,
        label: subCategory.name || subCategory.id,
      }))
      .sort((left, right) =>
        String(left.label).localeCompare(String(right.label), undefined, {
          sensitivity: "base",
        }),
      );
  }, [categories, filters.category_id]);

  const statusOptions = useMemo(
    () =>
      ORDER_STATUS_KEYS.map((status) => ({
        value: status,
        label: tOrders(`status.values.${status}`),
      })),
    [tOrders],
  );

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value || undefined }));
  }, []);

  const handleCategoryChange = useCallback((value) => {
    setFilters((prev) => ({
      ...prev,
      category_id: value || undefined,
      sub_category_id: undefined,
    }));
  }, []);

  const handleDateRangeChange = useCallback((value) => {
    setFilters((prev) => ({ ...prev, date_range: value || [] }));
  }, []);

  const handleSearch = useCallback(() => {
    fetchReport(filters);
  }, [fetchReport, filters]);

  const handleReset = useCallback(() => {
    const next = createDefaultFilters();
    setFilters(next);
    fetchReport(next);
  }, [fetchReport]);

  const handleExport = useCallback(async (format) => {
    if (!appliedPayload) return;
    setExportLoading(true);
    try {
      const file = await OrdersAPI.reportExport({ ...appliedPayload, format, locale });
      saveBlobAsFile(file.blob, file.filename);
    } catch (error) {
      message.error(await getBlobErrorMessage(error, t("exportError")));
    } finally {
      setExportLoading(false);
    }
  }, [appliedPayload, locale, message, t]);

  // With a record: that day's detail. Without: the same breakdown over the whole applied range.
  const handleOpenDetail = useCallback(
    async (record) => {
      setDetailFilters({ product: [], size: [], color: [] });
      setDetailData(null);
      setDrawerOpen(true);
      setDetailLoading(true);
      try {
        const response = await OrdersAPI.reportDayDetail({
          ...appliedPayload,
          ...(record?.date ? { date: record.date } : {}),
        });
        startTransition(() => {
          setDetailData(extractPayload(response));
        });
      } catch (error) {
        message.error(
          error?.response?.data?.error?.message || t("messages.loadDetailError"),
        );
        setDrawerOpen(false);
      } finally {
        setDetailLoading(false);
      }
    },
    [appliedPayload, message, t],
  );

  const datePresets = useMemo(
    () => [
      {
        label: t("filters.presets.today"),
        value: [dayjs(), dayjs()],
      },
      {
        label: t("filters.presets.weekly"),
        value: [dayjs().subtract(6, "day"), dayjs()],
      },
      {
        label: t("filters.presets.monthly"),
        value: [dayjs().subtract(29, "day"), dayjs()],
      },
    ],
    [t],
  );

  const columnFilterLabels = useMemo(
    () => ({
      search: tActions("search"),
      reset: tActions("reset"),
    }),
    [tActions],
  );

  const getTextColumnSearchProps = useCallback(
    (title, accessor) => ({
      filterDropdown: (dropdownProps) => (
        <TextColumnFilter
          {...dropdownProps}
          placeholder={t("filters.searchInColumn", { column: title })}
          labels={columnFilterLabels}
        />
      ),
      filterIcon: (filtered) => (
        <SearchOutlined style={{ color: filtered ? "var(--ej-accent)" : undefined }} />
      ),
      onFilter: (value, record) =>
        getTextValue(accessor(record)).includes(getTextValue(value)),
    }),
    [columnFilterLabels, t],
  );

  const detailRows = useMemo(
    () =>
      (detailData?.products || []).map((product) => {
        const children = product.children || [];
        return {
          ...product,
          children,
        };
      }),
    [detailData?.products],
  );

  const selectedDetailProductIds = detailRows
    .filter(row => detailFilters.product.map(String).includes(String(row.product_id || row.product_name)))
    .map(row => row.product_id).filter(Boolean);
  const detailVariantOptions = useProductVariantFilterOptions(selectedDetailProductIds, DETAIL_VARIANT_FIELDS);
  const detailDropdownOptions = useMemo(() => {
    const createOptions = (rows) =>
      Array.from(
        new Map(
          rows
            .filter((row) => row?.value && row?.text)
            .map((row) => [String(row.value), { text: row.text, value: row.value }]),
        ).values(),
      ).sort((left, right) =>
        String(left.text).localeCompare(String(right.text), undefined, {
          sensitivity: "base",
        }),
      );

    const selectedProducts = new Set(detailFilters.product.map(String));
    const children = detailRows
      .filter(product => !selectedProducts.size || selectedProducts.has(String(product.product_id || product.product_name)))
      .flatMap(product => product.children || []);

    return {
      products: createOptions(
        detailRows.map((product) => ({
          value: product.product_id || product.product_name,
          text: product.product_name,
        })),
      ),
      sizes: detailVariantOptions.active
        ? detailVariantOptions.fields.size.options.map(option => ({ value: option.value, text: option.label }))
        : createOptions(children.map(child => ({ value: child.size_id, text: child.size_name }))),
      colors: detailVariantOptions.active
        ? detailVariantOptions.fields.color.options.map(option => ({ value: option.value, text: option.label }))
        : createOptions(children.map(child => ({ value: child.color_id, text: child.color_name }))),
    };
  }, [detailRows, detailFilters.product, detailVariantOptions]);

  const filteredDetailRows = useMemo(() => {
    const selectedProducts = new Set(detailFilters.product.map(String));
    const selectedSizes = new Set(detailFilters.size.map(String));
    const selectedColors = new Set(detailFilters.color.map(String));
    const hasVariantFilter = selectedSizes.size > 0 || selectedColors.size > 0;

    return detailRows.flatMap((product) => {
      const productValue = String(product.product_id || product.product_name || "");
      if (selectedProducts.size && !selectedProducts.has(productValue)) return [];

      const children = hasVariantFilter
        ? (product.children || []).filter(
            (child) =>
              (!selectedSizes.size || selectedSizes.has(String(child.size_id || ""))) &&
              (!selectedColors.size || selectedColors.has(String(child.color_id || ""))),
          )
        : product.children || [];

      if (hasVariantFilter && !children.length) return [];
      if (!hasVariantFilter) return [{ ...product, children }];

      return [
        {
          ...product,
          children,
          item_quantity: children.reduce(
            (total, child) => total + Number(child.item_quantity || 0),
            0,
          ),
          revenue: children.reduce(
            (total, child) => total + Number(child.revenue || 0),
            0,
          ),
        },
      ];
    });
  }, [detailFilters, detailRows]);

  const handleDetailTableChange = useCallback((_, nextFilters) => {
    setDetailFilters(previous => resetProductVariantFilters(previous, {
      product: nextFilters.product_name || [],
      size: nextFilters.size_name || [],
      color: nextFilters.color_name || [],
    }, DETAIL_VARIANT_CONFIG));
  }, []);

  const dailyColumns = useMemo(
    () => [
      {
        title: t("table.date"),
        dataIndex: "date",
        key: "date",
        sorter: (left, right) => dayjs(left.date).valueOf() - dayjs(right.date).valueOf(),
        defaultSortOrder: "descend",
        render: (value) => dayjs(value).format("DD/MM/YYYY"),
        ...getTextColumnSearchProps(t("table.date"), (record) =>
          dayjs(record.date).format("DD/MM/YYYY"),
        ),
      },
      {
        title: t("table.orderCount"),
        dataIndex: "order_count",
        key: "order_count",
        align: "right",
        sorter: (left, right) => Number(left.order_count || 0) - Number(right.order_count || 0),
        render: formatCount,
        ...getTextColumnSearchProps(t("table.orderCount"), (record) => record.order_count),
      },
      {
        title: t("table.itemQuantity"),
        dataIndex: "item_quantity",
        key: "item_quantity",
        align: "right",
        sorter: (left, right) =>
          Number(left.item_quantity || 0) - Number(right.item_quantity || 0),
        render: formatCount,
        ...getTextColumnSearchProps(t("table.itemQuantity"), (record) => record.item_quantity),
      },
      {
        title: t("table.revenue"),
        dataIndex: "revenue",
        key: "revenue",
        align: "right",
        sorter: (left, right) => Number(left.revenue || 0) - Number(right.revenue || 0),
        render: formatMoney,
        ...getTextColumnSearchProps(t("table.revenue"), (record) => record.revenue),
      },
      {
        title: t("table.actions"),
        key: "actions",
        align: "center",
        render: (_, record) => (
          <Button
            type="link"
            icon={<EyeOutlined />}
            onClick={() => handleOpenDetail(record)}
          >
            {tActions("detail")}
          </Button>
        ),
      },
    ],
    [getTextColumnSearchProps, handleOpenDetail, t, tActions],
  );

  const detailColumns = useMemo(
    () => [
      {
        title: t("detailTable.product"),
        dataIndex: "product_name",
        key: "product_name",
        sorter: (left, right) =>
          String(left.product_name || "").localeCompare(String(right.product_name || "")),
        render: (value, record) => (record?.children ? <Text strong>{value}</Text> : ""),
        filters: detailDropdownOptions.products,
        filteredValue: detailFilters.product,
        filterSearch: true,
        onFilter: () => true,
      },
      {
        title: t("detailTable.size"),
        dataIndex: "size_name",
        key: "size_name",
        sorter: (left, right) =>
          String(left.size_name || "").localeCompare(
            String(right.size_name || ""),
          ),
        render: (value, record) => (record?.children ? "-" : value || "-"),
        filters: detailDropdownOptions.sizes,
        filterDropdown: props => (
          <SelectFilterDropdown {...props} key={detailVariantOptions.key} multiple
            options={detailDropdownOptions.sizes.map(option => ({ value: option.value, label: option.text }))}
            loading={detailVariantOptions.fields.size.loading}
            error={detailVariantOptions.fields.size.error} onRetry={detailVariantOptions.reload}
            labels={{ apply: tActions("apply"), reset: tActions("reset"), close: tActions("close") }} />
        ),
        filteredValue: detailFilters.size,
        filterSearch: true,
        onFilter: () => true,
      },
      {
        title: t("detailTable.color"),
        dataIndex: "color_name",
        key: "color_name",
        sorter: (left, right) =>
          String(left.color_name || "").localeCompare(
            String(right.color_name || ""),
          ),
        render: (value, record) => (record?.children ? "-" : value || "-"),
        filters: detailDropdownOptions.colors,
        filterDropdown: props => (
          <SelectFilterDropdown {...props} key={detailVariantOptions.key} multiple
            options={detailDropdownOptions.colors.map(option => ({ value: option.value, label: option.text }))}
            loading={detailVariantOptions.fields.color.loading}
            error={detailVariantOptions.fields.color.error} onRetry={detailVariantOptions.reload}
            labels={{ apply: tActions("apply"), reset: tActions("reset"), close: tActions("close") }} />
        ),
        filteredValue: detailFilters.color,
        filterSearch: true,
        onFilter: () => true,
      },
      {
        title: t("detailTable.itemQuantity"),
        dataIndex: "item_quantity",
        key: "item_quantity",
        align: "right",
        sorter: (left, right) =>
          Number(left.item_quantity || 0) - Number(right.item_quantity || 0),
        render: formatCount,
        ...getTextColumnSearchProps(t("detailTable.itemQuantity"), (record) => record.item_quantity),
      },
      {
        title: t("detailTable.revenue"),
        dataIndex: "revenue",
        key: "revenue",
        align: "right",
        sorter: (left, right) => Number(left.revenue || 0) - Number(right.revenue || 0),
        render: formatMoney,
        ...getTextColumnSearchProps(t("detailTable.revenue"), (record) => record.revenue),
      },
    ],
    [detailDropdownOptions, detailFilters, detailVariantOptions, getTextColumnSearchProps, t, tActions],
  );

  const summaryCards = useMemo(
    () => [
      {
        key: "total_orders",
        title: t("summary.totalOrders"),
        value: formatCount(reportData?.summary?.total_orders),
        dot: "#1F5F99",
      },
      {
        key: "total_items",
        title: t("summary.totalItems"),
        value: formatCount(reportData?.summary?.total_items),
        dot: "#0F6E73",
      },
      {
        key: "total_revenue",
        title: t("summary.totalRevenue"),
        value: formatMoney(reportData?.summary?.total_revenue),
        dot: "#C4560B",
      },
      {
        key: "total_days",
        title: t("summary.totalDays"),
        value: formatCount(reportData?.summary?.total_days),
        dot: "#5B3FB0",
      },
    ],
    [reportData?.summary, t],
  );

  return (
    <RequireRole anyOfRoles={["companyAdmin", "customerAdmin"]}>
      <Space direction="vertical" size={18} style={{ width: "100%" }}>
        <PageHeader
          className=""
          title={t("title")}
          description={
            <>
              {t(isCustomerAdmin ? "customerSubtitle" : "subtitle")}
              {reportData?.applied_range ? (
                <span className="block text-xs">
                  {t("rangeLabel", {
                    from: dayjs(reportData.applied_range.date_from).format("DD/MM/YYYY"),
                    to: dayjs(reportData.applied_range.date_to).format("DD/MM/YYYY"),
                  })}
                </span>
              ) : null}
            </>
          }
        />

        <Row gutter={[16, 16]}>
          {summaryCards.map((card) => (
            <Col xs={24} sm={12} xl={6} key={card.key}>
              <StatCard
                loading={loading}
                label={card.title}
                value={card.value}
                accent={card.dot}
              />
            </Col>
          ))}
        </Row>

        <Card
          title={t("filters.title")}
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} onClick={handleReset}>
                {t("filters.reset")}
              </Button>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
                {t("filters.search")}
              </Button>
              <ReportExportButton onExport={handleExport} loading={exportLoading}
                disabled={!appliedPayload || loading} label={t("exportReport")} />
            </Space>
          }
        >
          <Row gutter={[16, 16]}>
            {!isCustomerAdmin && <Col xs={24} lg={8}>
              <Text strong>{tGroups("customerOrPartnerFilter")}</Text>
              <CustomerEntityFilter
                value={filters.entity_ids}
                onChange={(entity_ids) => setFilters((prev) => ({ ...prev, entity_ids }))}
                style={{ width: "100%", marginTop: 8 }}
              />
            </Col>}
            <Col xs={24} md={12} lg={5}>
              <Text strong>{t("filters.category")}</Text>
              <Select
                allowClear
                showSearch
                value={filters.category_id}
                onChange={handleCategoryChange}
                options={categoryOptions}
                loading={filterOptionsLoading}
                placeholder={t("filters.categoryPlaceholder")}
                style={{ width: "100%", marginTop: 8 }}
                optionFilterProp="label"
              />
            </Col>
            <Col xs={24} md={12} lg={5}>
              <Text strong>{t("filters.subCategory")}</Text>
              <Select
                allowClear
                showSearch
                value={filters.sub_category_id}
                onChange={(value) => handleFilterChange("sub_category_id", value)}
                options={subCategoryOptions}
                loading={filterOptionsLoading}
                disabled={!filters.category_id}
                placeholder={t("filters.subCategoryPlaceholder")}
                style={{ width: "100%", marginTop: 8 }}
                optionFilterProp="label"
              />
            </Col>
            <Col xs={24} md={12} lg={6}>
              <Text strong>{t("filters.orderStatus")}</Text>
              <Select
                allowClear
                showSearch
                mode="multiple"
                value={filters.order_status}
                onChange={(value) => handleFilterChange("order_status", value)}
                options={statusOptions}
                placeholder={t("filters.orderStatusPlaceholder")}
                style={{ width: "100%", marginTop: 8 }}
                optionFilterProp="label"
              />
            </Col>
            <Col xs={24}>
              <Text strong>{t("filters.orderDate")}</Text>
              <RangePicker
                allowClear={false}
                value={filters.date_range}
                onChange={handleDateRangeChange}
                presets={datePresets}
                style={{ width: "100%", marginTop: 8 }}
                format="DD/MM/YYYY"
              />
            </Col>
          </Row>
        </Card>

        <Card
          title={t("table.title")}
          variant="borderless"
          extra={
            <Button
              icon={<FunctionOutlined />}
              onClick={() => handleOpenDetail(null)}
              disabled={!appliedPayload || loading || !deferredDailyRows?.length}
            >
              {t("table.showTotal")}
            </Button>
          }
        >
          <Table
            rowKey="date"
            loading={loading}
            columns={dailyColumns}
            dataSource={deferredDailyRows}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 860 }}
            locale={{
              emptyText: <Empty description={t("messages.empty")} />,
            }}
          />
        </Card>

        <Drawer
          title={
            detailData?.date
              ? t("drawer.title", { date: dayjs(detailData.date).format("DD/MM/YYYY") })
              : detailData?.applied_range
                ? t("drawer.totalTitle", {
                    from: dayjs(detailData.applied_range.date_from).format("DD/MM/YYYY"),
                    to: dayjs(detailData.applied_range.date_to).format("DD/MM/YYYY"),
                  })
                : t("drawer.fallbackTitle")
          }
          width={860}
          open={drawerOpen}
          onClose={() => {
            setDrawerOpen(false);
            setDetailData(null);
            setDetailFilters({ product: [], size: [], color: [] });
          }}
          destroyOnHidden
        >
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={8}>
                <Card loading={detailLoading}>
                  <Statistic
                    title={t("drawer.totalOrders")}
                    value={formatCount(detailData?.summary?.total_orders)}
                  />
                </Card>
              </Col>
              <Col xs={24} md={8}>
                <Card loading={detailLoading}>
                  <Statistic
                    title={t("drawer.totalItems")}
                    value={formatCount(detailData?.summary?.total_items)}
                  />
                </Card>
              </Col>
              <Col xs={24} md={8}>
                <Card loading={detailLoading}>
                  <Statistic
                    title={t("drawer.totalRevenue")}
                    value={formatMoney(detailData?.summary?.total_revenue)}
                  />
                </Card>
              </Col>
            </Row>

            <Table
              rowKey={(row) =>
                row.product_id ||
                row.key ||
                `${row.product_name}-${row.size_name || "na"}-${row.color_name || "na"}`
              }
              loading={detailLoading}
              columns={detailColumns}
              dataSource={filteredDetailRows}
              onChange={handleDetailTableChange}
              pagination={{ pageSize: 10, showSizeChanger: false }}
              expandable={{ defaultExpandAllRows: true }}
              locale={{
                emptyText: <Empty description={t("messages.emptyDetail")} />,
              }}
            />
          </Space>
        </Drawer>
      </Space>
    </RequireRole>
  );
}
