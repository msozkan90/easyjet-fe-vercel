import { hasAnyRole, hasRole } from "@/utils/rbac";

/** Customers of the EasyJet label service only buy shipping labels; they have no production. */
export const isLabelServiceCustomer = (user) =>
  Boolean(user?.entity?.is_label_service) &&
  hasAnyRole(user, ["customerAdmin", "customerWorker"]);

export const isLabelServiceCompanyAdmin = (user) =>
  Boolean(user?.entity?.is_label_service) && hasRole(user, "companyAdmin");

export const isLabelServiceUser = (user) =>
  isLabelServiceCustomer(user) || isLabelServiceCompanyAdmin(user);
