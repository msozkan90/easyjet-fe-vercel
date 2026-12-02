"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import {
  App as AntdApp,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  CloudDownloadOutlined,
  FilePdfOutlined,
  FileSearchOutlined,
  SendOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import RequireRole from "@/components/common/Access/RequireRole";
import CrudTable from "@/components/common/table/CrudTable";
import PageHeader from "@/components/ui/PageHeader";
import RowActions from "@/components/ui/RowActions";
import StatusTag from "@/components/ui/StatusTag";
import { useTranslations } from "@/i18n/use-translations";
import { ParkbeyAPI } from "@/utils/api";
import { makeListRequest } from "@/utils/listPayload";
import { normalizeListAndMeta } from "@/utils/normalizeListAndMeta";

const LABEL_FILE_ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,image/gif";

const formatDate = (value) => (value ? dayjs(value).format("YYYY-MM-DD HH:mm") : "-");

const errorMessage = (error, fallback) =>
  error?.response?.data?.error?.message || error?.message || fallback;

/** Parkbey (DHL) etiketleri: tekli manifest olusturma/indirme ve bekleyen etikete dosya ekleme. */
export default function ParkbeyManifestsPage() {
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.parkbeyManifests");
  const tableRef = useRef(null);
  const [manifestTarget, setManifestTarget] = useState(null);
  const [creating, setCreating] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [uploadingId, setUploadingId] = useState(null);
  const [form] = Form.useForm();

  const request = useMemo(
    () =>
      makeListRequest(
        ParkbeyAPI.listLabels,
        {
          defaultSort: [{ field: "created_at", direction: "desc" }],
          filterTransform: (filters = {}) => {
            const next = { ...filters };
            const created = next.created_at;
            delete next.created_at;
            if (created?.gte) next.date_from = created.gte;
            if (created?.lte) next.date_to = created.lte;
            return next;
          },
        },
        normalizeListAndMeta,
      ),
    [],
  );

  const openManifestModal = useCallback(
    (record) => {
      setManifestTarget(record);
      form.setFieldsValue({
        package_id: record?.dhl_package_id || "",
        from_postal_code: record?.from_postal_code || "",
      });
    },
    [form],
  );

  const handleCreateManifest = useCallback(async () => {
    if (!manifestTarget) return;
    try {
      const values = await form.validateFields();
      setCreating(true);
      await ParkbeyAPI.createManifest(manifestTarget.id, {
        package_id: values.package_id?.trim() || undefined,
        from_postal_code: values.from_postal_code?.trim() || undefined,
      });
      message.success(t("messages.manifestRequested"));
      setManifestTarget(null);
      tableRef.current?.reload();
    } catch (error) {
      if (error?.errorFields) return;
      message.error(errorMessage(error, t("messages.manifestFailed")));
      tableRef.current?.reload();
    } finally {
      setCreating(false);
    }
  }, [form, manifestTarget, message, t]);

  const handleDownload = useCallback(
    async (manifest) => {
      setDownloadingId(manifest.id);
      try {
        const response = await ParkbeyAPI.downloadManifest(manifest.id);
        const result = response?.data ?? response;
        const files = Array.isArray(result?.files) ? result.files : [];
        if (files.length) {
          message.success(t("messages.downloadReady", { count: files.length }));
        } else {
          message.info(t("messages.downloadNotReady", { status: result?.status || "-" }));
        }
        tableRef.current?.reload();
      } catch (error) {
        message.error(errorMessage(error, t("messages.downloadFailed")));
      } finally {
        setDownloadingId(null);
      }
    },
    [message, t],
  );

  const handleUpload = useCallback(
    async (record, files) => {
      const file = files?.[0];
      if (!file) return;
      setUploadingId(record.id);
      try {
        const payload = new FormData();
        payload.append("label_file", file);
        await ParkbeyAPI.attachLabelFile(record.id, payload);
        message.success(t("messages.labelAttached"));
        tableRef.current?.reload();
      } catch (error) {
        message.error(errorMessage(error, t("messages.labelAttachFailed")));
      } finally {
        setUploadingId(null);
      }
    },
    [message, t],
  );

  const renderManifests = useCallback(
    (record) => {
      const manifests = Array.isArray(record?.manifests) ? record.manifests : [];
      if (!manifests.length) {
        return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("manifests.empty")} />;
      }
      return (
        <div className="space-y-3">
          {manifests.map((manifest) => {
            const files = Array.isArray(manifest.files) ? manifest.files : [];
            return (
              <div
                key={manifest.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3"
              >
                <Space direction="vertical" size={2}>
                  <Space wrap>
                    <StatusTag status={String(manifest.status || "").toLowerCase()}>
                      {manifest.status}
                    </StatusTag>
                    <Typography.Text type="secondary">
                      {t("manifests.createdAt")}: {formatDate(manifest.created_at)}
                    </Typography.Text>
                    {manifest.downloaded_at ? (
                      <Typography.Text type="secondary">
                        {t("manifests.downloadedAt")}: {formatDate(manifest.downloaded_at)}
                      </Typography.Text>
                    ) : null}
                  </Space>
                  <Typography.Text className="ej-mono">
                    {t("manifests.requestId")}: {manifest.request_id || "-"} ·{" "}
                    {t("manifests.packageIds")}: {(manifest.package_ids || []).join(", ") || "-"} ·{" "}
                    {t("manifests.fromPostalCode")}: {manifest.from_postal_code || "-"}
                  </Typography.Text>
                  {manifest.last_error?.message ? (
                    <Typography.Text type="danger">{manifest.last_error.message}</Typography.Text>
                  ) : null}
                </Space>
                <Space wrap>
                  {files.map((file, index) => (
                    <Button
                      key={file.key || file.url || index}
                      href={file.url}
                      target="_blank"
                      rel="noreferrer"
                      icon={<FilePdfOutlined />}
                    >
                      {file.manifest_id || t("manifests.file", { index: index + 1 })}
                    </Button>
                  ))}
                  {manifest.request_id ? (
                    <Button
                      type="primary"
                      icon={<CloudDownloadOutlined />}
                      loading={downloadingId === manifest.id}
                      onClick={() => handleDownload(manifest)}
                    >
                      {files.length ? t("actions.refreshManifest") : t("actions.downloadManifest")}
                    </Button>
                  ) : null}
                </Space>
              </div>
            );
          })}
        </div>
      );
    },
    [downloadingId, handleDownload, t],
  );

  const columns = useMemo(
    () => [
      {
        title: t("columns.createdAt"),
        dataIndex: "created_at",
        sorter: true,
        width: 150,
        filter: { type: "dateRange", placeholder: t("filters.createdAt") },
        render: formatDate,
      },
      {
        title: t("columns.order"),
        dataIndex: "search",
        filter: { type: "text", placeholder: t("filters.search") },
        render: (_, record) => (
          <Space direction="vertical" size={0}>
            {record.order_number ? (
              <Link href={`/dashboard/order/detail/${encodeURIComponent(record.order_number)}`}>
                {record.order_number}
              </Link>
            ) : (
              "-"
            )}
            <Typography.Text type="secondary">{record.shipment_number || ""}</Typography.Text>
          </Space>
        ),
      },
      {
        title: t("columns.parkbeyShipment"),
        dataIndex: "parkbey_shipment_id",
        render: (value, record) => (
          <Space direction="vertical" size={0}>
            <Typography.Text className="ej-mono" copyable={Boolean(value)}>
              {value || "-"}
            </Typography.Text>
            <Typography.Text type="secondary" className="ej-mono">
              {t("columns.tracking")}: {record.tracking_number || "-"}
            </Typography.Text>
            <Typography.Text type="secondary" className="ej-mono">
              {t("columns.packageId")}: {record.dhl_package_id || "-"}
            </Typography.Text>
          </Space>
        ),
      },
      {
        title: t("columns.service"),
        dataIndex: "service",
        width: 110,
        render: (value, record) => (
          <Space size={4} wrap>
            <span>{value || "-"}</span>
            {record.test_label ? <Tag color="orange">{t("tags.test")}</Tag> : null}
          </Space>
        ),
      },
      {
        title: t("columns.labelFile"),
        dataIndex: "label_status",
        width: 170,
        filter: {
          type: "select",
          placeholder: t("filters.labelStatus"),
          options: [
            { value: "pending", label: t("labelStatus.pending") },
            { value: "ready", label: t("labelStatus.ready") },
          ],
        },
        render: (_, record) =>
          record.label_pending ? (
            <StatusTag status="pending">{t("labelStatus.pending")}</StatusTag>
          ) : (
            <Space size={4} wrap>
              <StatusTag status="completed">{t("labelStatus.ready")}</StatusTag>
              {record.label_file_source === "manual" ? (
                <Tag>{t("tags.manual")}</Tag>
              ) : null}
            </Space>
          ),
      },
      {
        title: t("columns.lastManifest"),
        key: "last_manifest",
        width: 150,
        render: (_, record) => {
          const last = record.manifests?.[0];
          if (!last) return <Typography.Text type="secondary">-</Typography.Text>;
          return (
            <Tooltip title={formatDate(last.created_at)}>
              <span>
                <StatusTag status={String(last.status || "").toLowerCase()}>{last.status}</StatusTag>
              </span>
            </Tooltip>
          );
        },
      },
      {
        title: t("columns.actions"),
        key: "actions",
        width: 140,
        render: (_, record) => (
          <RowActions
            actions={[
              {
                key: "manifest",
                iconOnly: true,
                icon: <SendOutlined />,
                label: t("actions.createManifest"),
                onClick: () => openManifestModal(record),
              },
              record.label_url
                ? {
                    key: "label",
                    iconOnly: true,
                    icon: <FileSearchOutlined />,
                    label: t("actions.openLabel"),
                    href: record.label_url,
                    target: "_blank",
                  }
                : null,
            ]}
            menuItems={[
              {
                key: "upload",
                icon: <UploadOutlined />,
                label:
                  uploadingId === record.id
                    ? t("actions.uploading")
                    : record.label_pending
                      ? t("actions.uploadLabel")
                      : t("actions.replaceLabel"),
                disabled: uploadingId === record.id,
                pickFiles: {
                  multiple: false,
                  accept: LABEL_FILE_ACCEPT,
                  onPick: (files) => handleUpload(record, files),
                },
              },
            ]}
          />
        ),
      },
    ],
    [handleUpload, openManifestModal, t, uploadingId],
  );

  return (
    <RequireRole anyOfRoles={["systemadmin"]}>
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <PageHeader title={t("title")} description={t("subtitle")} className="" />
        <CrudTable
          ref={tableRef}
          rowKey="id"
          columns={columns}
          request={request}
          initialPageSize={20}
          initialFilters={{ label_status: "pending", search: "", created_at: undefined }}
          tableProps={{
            locale: { emptyText: t("table.noData") },
            scroll: { x: true },
            expandable: {
              expandedRowRender: renderManifests,
              rowExpandable: () => true,
            },
          }}
        />
      </Space>

      <Modal
        title={t("modal.title", { shipment: manifestTarget?.parkbey_shipment_id || "" })}
        open={Boolean(manifestTarget)}
        onCancel={() => setManifestTarget(null)}
        onOk={handleCreateManifest}
        okText={t("modal.submit")}
        confirmLoading={creating}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">{t("modal.description")}</Typography.Paragraph>
        <Form form={form} layout="vertical">
          <Form.Item
            label={t("modal.packageId")}
            name="package_id"
            extra={t("modal.packageIdHelp")}
            rules={[{ required: true, whitespace: true, message: t("validation.required") }]}
          >
            <Input className="ej-mono" placeholder={t("modal.packageIdPlaceholder")} />
          </Form.Item>
          <Form.Item
            label={t("modal.fromPostalCode")}
            name="from_postal_code"
            rules={[{ required: true, whitespace: true, message: t("validation.required") }]}
          >
            <Input className="ej-mono" placeholder="75081-1955" />
          </Form.Item>
        </Form>
      </Modal>
    </RequireRole>
  );
}
