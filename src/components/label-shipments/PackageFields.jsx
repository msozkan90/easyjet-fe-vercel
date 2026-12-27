"use client";

import { Form, InputNumber } from "antd";
import { useTranslations } from "@/i18n/use-translations";
import { isValidWeight } from "./labelShipment.helpers";

/** Weight and size inputs of a label form. */
export default function PackageFields() {
  const t = useTranslations("dashboard.labelShipments");
  return (
    <>
      <div className="grid grid-cols-2 gap-x-3">
        <Form.Item name="weight_lb" label={t("new.weightLb")} required dependencies={["weight_oz"]}>
          <InputNumber min={0} max={150} precision={0} style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item
          name="weight_oz"
          label={t("new.weightOz")}
          required
          dependencies={["weight_lb"]}
          rules={[
            ({ getFieldsValue }) => ({
              validator: () =>
                isValidWeight(getFieldsValue(["weight_lb", "weight_oz"]))
                  ? Promise.resolve()
                  : Promise.reject(new Error(t("new.weightInvalid"))),
            }),
          ]}
        >
          <InputNumber min={0} precision={2} style={{ width: "100%" }} />
        </Form.Item>
      </div>
      <div className="grid grid-cols-3 gap-x-3">
        {["length_in", "width_in", "height_in"].map((name) => (
          <Form.Item
            key={name}
            name={name}
            label={t(`new.${name}`)}
            rules={[{ required: true, message: t("new.required") }]}
          >
            <InputNumber min={0.1} max={200} precision={2} style={{ width: "100%" }} />
          </Form.Item>
        ))}
      </div>
    </>
  );
}
