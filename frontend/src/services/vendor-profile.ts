export type VendorProfile = { id: string; name: string };

type ApiResponse = { data?: VendorProfile; error?: { code: string; message: string } };

async function request(path: string, init?: RequestInit): Promise<VendorProfile> {
  const response = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const payload = (await response.json()) as ApiResponse;
  if (!response.ok || !payload.data) {
    throw new Error(payload.error?.message ?? "無法取得廠商資料。");
  }
  return payload.data;
}

export function getVendorProfile() {
  return request("/api/vendors/me");
}

export function updateVendorProfile(name: string) {
  return request("/api/vendors/me", { method: "PATCH", body: JSON.stringify({ name }) });
}
