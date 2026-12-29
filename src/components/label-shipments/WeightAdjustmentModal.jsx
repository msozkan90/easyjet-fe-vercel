"use client";

import { useEffect } from "react";
import { Alert, App as AntdApp, Form, Input, InputNumber, Modal, Radio } from "antd";
import FormActions from "@/components/ui/FormActions";
import { useSubmitHandler } from "@/hooks/useSubmitHandler";
import { useTranslations } from "@/i18n/use-translations";
import { LabelShipmentsAPI } from "@/utils/api";
import { formatMoney } from "@/utils/formatMoney";
import { apiError, formatWeight, totalOunces } from "./labelShipment.helpers";

/** System Admin passes the provider's weight difference on to the customer. */
export default function WeightAdjustmentModal({ shipment, onClose, onDone }) {
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.labelShipments");
  const [form] = Form.useForm();
  const amount = Form.useWatch("amount", form);
  const refund = Form.useWatch("direction", form) === "refund";
  const customerAmount = Number(amount || 0) * Number(shipment?.multiplier || 0);

  useEffect(() => {
    if (shipment) form.resetFields();
  }, [form, shipment]);

  const [submit, submitting] = useSubmitHandler(async (values) => {
    try {
      await LabelShipmentsAPI.addAdjustment(shipment.id, {
        provider_reference: values.provider_reference,
        actual_weight_oz: totalOunces(values),
        provider_amount: values.direction === "refund" ? -values.amount : values.amount,
        note: values.note,
      });
      message.success(t("messages.adjusted"));
      onDone();
    } catch (error) {
      message.error(apiError(error).message || t("messages.actionFailed"));
    }
  });

  return (
    <Modal
      open={Boolean(shipment)}
      title={shipment ? t("adjust.title", { number: shipment.number }) : null}
      onCancel={onClose}
      footer={null}
      maskClosable={false}
      forceRender
    >
      {shipment ? (
        <p className="mt-0 text-text-secondary">
          {t("adjust.summary", {
            customer: shipment.customer?.name || "-",
            tracking: shipment.tracking_number || "-",
            weight: formatWeight(shipment.weight_oz),
          })}
        </p>
      ) : null}
      <Form
        form={form}
        layout="vertical"
        onFinish={submit}
        disabled={submitting}
        initialValues={{ direction: "charge" }}
      >
        <Form.Item
          name="provider_reference"
          label={t("adjust.reference")}
          extra={t("adjust.referenceHint")}
          rules={[{ required: true, whitespace: true, message: t("new.required") }]}
        >
          <Input maxLength={100} />
        </Form.Item>
        <div className="grid grid-cols-2 gap-x-3">
          <Form.Item name="weight_lb" label={t("adjust.weightLb")} required>
            <InputNumber min={0} max={150} precision={0} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            name="weight_oz"
            label={t("adjust.weightOz")}
            required
            dependencies={["weight_lb"]}
            rules={[
              ({ getFieldsValue }) => ({
                validator: () => {
                  const total = totalOunces(getFieldsValue(["weight_lb", "weight_oz"]));
                  return total > 0 && total <= 2400
                    ? Promise.resolve()
                    : Promise.reject(new Error(t("new.weightInvalid")));
                },
              }),
            ]}
          >
            <InputNumber min={0} precision={2} style={{ width: "100%" }} />
          </Form.Item>
        </div>
        <Form.Item name="direction" label={t("adjust.direction")}>
          <Radio.Group
            optionType="button"
            options={[
              { value: "charge", label: t("adjust.charge") },
              { value: "refund", label: t("adjust.refund") },
            ]}
          />
        </Form.Item>
        <Form.Item
          name="amount"
          label={t("adjust.amount")}
          extra={t("adjust.amountHint")}
          rules={[{ required: true, message: t("new.required") }]}
        >
          <InputNumber min={0.01} max={1000} precision={2} prefix="$" style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item name="note" label={t("fields.note")} extra={t("adjust.noteHint")}>
          <Input.TextArea maxLength={500} rows={2} />
        </Form.Item>
        {customerAmount > 0 ? (
          <Alert
            type="info"
            showIcon
            className="mb-4!"
            message={t(refund ? "adjust.previewRefund" : "adjust.previewCharge", {
              amount: formatMoney(customerAmount),
              multiplier: shipment?.multiplier,
            })}
          />
        ) : null}
        <FormActions onCancel={onClose} loading={submitting} submitText={t("adjust.submit")} />
      </Form>
    </Modal>
  );
}
