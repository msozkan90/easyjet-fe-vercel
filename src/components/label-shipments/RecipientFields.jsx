"use client";

import { App as AntdApp, Form, Input, Select } from "antd";
import GooglePlacesAutocomplete from "@/components/common/forms/GooglePlacesAutocomplete";
import { useTranslations } from "@/i18n/use-translations";
import { US_STATE_OPTIONS } from "./labelShipment.helpers";

/** Address part of a label form; `onPlaceSelect` runs after a searched address filled the form. */
export default function RecipientFields({ form, searchKey, onPlaceSelect }) {
  const { message } = AntdApp.useApp();
  const t = useTranslations("dashboard.labelShipments");
  const required = [{ required: true, whitespace: true, message: t("new.required") }];

  const selectPlace = (place) => {
    if (place.country && place.country !== "US") {
      message.warning(t("errors.usOnly"));
      return;
    }
    form.setFieldsValue({
      ship_to_street1: place.street1,
      ship_to_street2: place.street2 || undefined,
      ship_to_city: place.city,
      ship_to_state: place.state,
      ship_to_postal_code: place.postalCode,
    });
    onPlaceSelect?.();
  };

  return (
    <>
      <Form.Item label={t("new.searchAddress")}>
        <GooglePlacesAutocomplete
          key={searchKey}
          placeholder={t("new.searchAddressPlaceholder")}
          onPlaceSelect={selectPlace}
        />
      </Form.Item>
      <Form.Item name="ship_to_name" label={t("new.name")} rules={required}>
        <Input maxLength={200} />
      </Form.Item>
      <Form.Item name="ship_to_street1" label={t("new.street1")} rules={required}>
        <Input maxLength={400} />
      </Form.Item>
      <Form.Item name="ship_to_street2" label={t("new.street2")}>
        <Input maxLength={400} />
      </Form.Item>
      <div className="grid gap-x-3 sm:grid-cols-[2fr_1fr_1fr]">
        <Form.Item name="ship_to_city" label={t("new.city")} rules={required}>
          <Input maxLength={100} />
        </Form.Item>
        <Form.Item
          name="ship_to_state"
          label={t("new.state")}
          rules={[{ required: true, message: t("new.required") }]}
        >
          <Select showSearch options={US_STATE_OPTIONS} />
        </Form.Item>
        <Form.Item
          name="ship_to_postal_code"
          label={t("new.postalCode")}
          rules={[
            ...required,
            { pattern: /^\s*\d{5}(-?\d{4})?\s*$/, message: t("new.postalCodeInvalid") },
          ]}
        >
          <Input maxLength={10} />
        </Form.Item>
      </div>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Form.Item name="ship_to_phone" label={t("new.phone")}>
          <Input maxLength={50} />
        </Form.Item>
        <Form.Item
          name="ship_to_email"
          label={t("new.email")}
          rules={[{ type: "email", message: t("new.emailInvalid") }]}
        >
          <Input maxLength={255} />
        </Form.Item>
      </div>
    </>
  );
}
