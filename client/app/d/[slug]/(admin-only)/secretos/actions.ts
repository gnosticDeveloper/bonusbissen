"use server";

import { dashboardRequest } from "@/lib/api";
import { IntegrationCreateRequest, IntegrationResponse } from "@/lib/types/integration";

const JSON_HEADERS = { "Content-Type": "application/json" };

export const getSecrets = async () => {
  const response = await dashboardRequest<Array<IntegrationResponse>>("/integrations");
  return response;
};

export const createSecret = async (value: IntegrationCreateRequest) => {
  return await dashboardRequest<IntegrationResponse>("/integrations", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(value),
  });
};

export const deactivateSecret = async (id: string) => {
  return await dashboardRequest<void>(`/integrations/${id}`, { method: "DELETE" });
};
