"use client";

import { useEffect, useState } from "react";
import { Alert, App as AntdApp, Button, Form, Input, InputNumber, Modal, Radio, Upload } from "antd";
import { UploadOutlined } from "@ant-design/icons";
import FormActions from "@/components/ui/FormActions";
import { useSubmitHandler } from "@/hooks/useSubmitHandler";
import { useTranslations } from "@/i18n/use-translations";
import { LabelShipmentsAPI } from "@/utils/api";
import { formatMoney } from "@/utils/formatMoney";
import { apiError, providerName } from "./labelShipment.helpers";

const LABEL_FILE_ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,image/gif";

/** System Admin decides what the provider never confirmed: the label is valid or the money goes back. */
export default function ResolveReviewModal({ shipment, onClose, onDone }) {
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.labelShipments");
  const [form] = Form.useForm();
  const [files, setFiles] = useState([]);
  const decision = Form.useWatch("decision", form);
  const unknownPurchase = !shipment?.purchased_at;
  const required = [{ required: true, whitespace: true, message: t("new.required") }];

  useEffect(() => {
    if (!shipment) return;
    form.resetFields();
    setFiles([]);
  }, [form, shipment]);

  const [submit, submitting] = useSubmitHandler(async (values) => {
    const payload = new FormData();
    Object.entries(values).forEach(([key, value]) => {
      if (key !== "label_file" && value !== undefined && value !== null && value !== "") {
        payload.append(key, value);
      }
    });
    if (values.decision === "confirm" && files[0]) payload.append("label_file", files[0]);
    try {
      await LabelShipmentsAPI.resolve(shipment.id, payload);
      message.success(t("messages.resolved"));
      onDone();
    } catch (error) {
      message.error(apiError(error).message || t("messages.actionFailed"));
    }
  });

  return (
    <Modal
      open={Boolean(shipment)}
      title={shipment ? t("resolve.title", { number: shipment.number }) : null}
      onCancel={onClose}
      footer={null}
      maskClosable={false}
      forceRender
    >
      {shipment ? (
        <Alert
          type="warning"
          showIcon
          className="mb-4!"
          message={t(unknownPurchase ? "resolve.unknownPurchase" : "resolve.stuckVoid", {
            provider: providerName(shipment.provider),
            price: formatMoney(shipment.price),
          })}
        />
      ) : null}
      <Form form={form} layout="vertical" onFinish={submit} disabled={submitting}>
        <Form.Item
          name="decision"
          label={t("resolve.decision")}
          rules={[{ required: true, message: t("new.required") }]}
        >
          <Radio.Group className="flex! flex-col gap-2">
            <Radio value="confirm">
              {t(unknownPurchase ? "resolve.confirmPurchase" : "resolve.keepLabel")}
            </Radio>
            <Radio value="refund">
              {t(unknownPurchase ? "resolve.refundPurchase" : "resolve.refundVoid")}
            </Radio>
          </Radio.Group>
        </Form.Item>
        {decision === "confirm" ? (
          <>
            {unknownPurchase ? (
              <>
                <Form.Item name="tracking_number" label={t("fields.tracking")} rules={required}>
                  <Input maxLength={255} />
                </Form.Item>
                <Form.Item
                  name="provider_label_id"
                  label={t("fields.providerLabelId")}
                  extra={t("resolve.providerLabelIdHint")}
                >
                  <Input maxLength={255} />
                </Form.Item>
                <Form.Item
                  name="provider_cost"
                  label={t("resolve.cost")}
                  extra={t("resolve.costHint", { cost: formatMoney(shipment?.cost) })}
                >
                  <InputNumber min={0.01} max={10000} precision={2} prefix="$" style={{ width: "100%" }} />
                </Form.Item>
              </>
            ) : null}
            <Form.Item
              name="label_file"
              label={t("resolve.file")}
              extra={t("resolve.fileHint")}
              rules={[
                {
                  required: !shipment?.label_url,
                  validator: () =>
                    files.length || shipment?.label_url
                      ? Promise.resolve()
                      : Promise.reject(new Error(t("resolve.fileRequired"))),
                },
              ]}
            >
              <Upload
                accept={LABEL_FILE_ACCEPT}
                maxCount={1}
                fileList={files}
                beforeUpload={(file) => {
                  setFiles([file]);
                  return false;
                }}
                onRemove={() => setFiles([])}
              >
                <Button icon={<UploadOutlined />}>{t("resolve.chooseFile")}</Button>
              </Upload>
            </Form.Item>
          </>
        ) : null}
        <Form.Item name="note" label={t("fields.note")}>
          <Input.TextArea maxLength={500} rows={2} />
        </Form.Item>
        <FormActions
          onCancel={onClose}
          loading={submitting}
          disabled={!decision}
          danger={decision === "refund"}
          submitText={t(decision === "refund" ? "resolve.submitRefund" : "resolve.submitConfirm")}
        />
      </Form>
    </Modal>
  );
}
