// Shipping scopes mean something else for customers who only buy labels.
const LABEL_SERVICE_SCOPES = ["shipping:read", "shipping:write", "shipping:purchase"];

export const scopeLabel = (t, scope, isLabelService) =>
  t(isLabelService && LABEL_SERVICE_SCOPES.includes(scope) ? `labelService.scopes.${scope}` : `scopes.${scope}`);
