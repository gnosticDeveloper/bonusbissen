"use server";

import { clearAllSessions } from "@/lib/auth/refresh";
import { ActionResult, optionalCustomerRequest, publicRequest, request } from "@/lib/api";
import { Location, Business } from "@/lib/types/business";
import { PagedResponse } from "@/lib/types/paging";
import { PointsResponse } from "@/lib/types/customer";
import { UserInfo } from "@/lib/types/customer";
import { redirect } from "next/navigation";
import { cache } from "react";

/**
 *
 * @returns An object that details the points and total exchanges made by the logged-in user in each organization they are affiliated with.
 */
export async function getPoints(): Promise<ActionResult<PointsResponse>> {
  return request<PointsResponse>("/exchanges/summary");
}

export interface GetBusinessesParams {
  page?: number; // 0-indexed, default 0 (convención de Spring Pageable)
  size?: number;
  city?: string;
}
/**
 * Get all the nearby businesses on the current user's city. This should accept an argument "city" or "postal_code" to avoid showing users businesses out of their interests (the ones that are in other town, city, or even province - too far away).
 *
 * @returns An object containing all local business nearby the logged-in user.
 */
export async function getBusinesses({ page = 0, size = 10, city }: GetBusinessesParams = {}): Promise<ActionResult<PagedResponse<Business>>> {
  const params = new URLSearchParams();
  params.append("page", page.toString());
  params.append("size", size.toString());
  if (city) params.append("city", city);

  // With a customer session the backend fills in the viewer's balance on each card.
  return optionalCustomerRequest<PagedResponse<Business>>(`/discover/storefronts?${params.toString()}`);
}

export async function getLocations(): Promise<ActionResult<Location[]>> {
  return publicRequest<Location[]>("/discover/cities");
}

export const getMe = cache(async () => {
  return request<UserInfo>("/users/me");
});

export async function signOut() {
  await clearAllSessions();
  return redirect("/sign-in");
}
