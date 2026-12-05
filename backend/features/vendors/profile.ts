import type { Vendor } from "../../../contract";

export type AuthenticatedUser = {
  id: string;
  role: "admin" | "vendor" | "student";
};

export type VendorProfile = Pick<Vendor, "id" | "name">;

export interface VendorRepository {
  findByUserId(userId: string): Promise<Vendor | null>;
  updateName(vendorId: string, name: string): Promise<Vendor>;
}

export class VendorProfileError extends Error {
  constructor(
    public readonly code: "FORBIDDEN" | "NOT_FOUND" | "VALIDATION_ERROR",
    message: string,
  ) {
    super(message);
    this.name = "VendorProfileError";
  }
}

function requireVendor(user: AuthenticatedUser): void {
  if (user.role !== "vendor") {
    throw new VendorProfileError("FORBIDDEN", "只有廠商可以管理餐車資料。");
  }
}

function toProfile(vendor: Vendor): VendorProfile {
  return { id: vendor.id, name: vendor.name };
}

export function createVendorProfileService(repository: VendorRepository) {
  return {
    async getMe(user: AuthenticatedUser): Promise<VendorProfile> {
      requireVendor(user);
      const vendor = await repository.findByUserId(user.id);
      if (!vendor) {
        throw new VendorProfileError("NOT_FOUND", "找不到目前登入者的廠商資料。");
      }
      return toProfile(vendor);
    },

    async updateMe(user: AuthenticatedUser, name: string): Promise<VendorProfile> {
      requireVendor(user);
      const trimmedName = name.trim();
      if (!trimmedName) {
        throw new VendorProfileError("VALIDATION_ERROR", "餐車名稱不可為空白。");
      }
      const vendor = await repository.findByUserId(user.id);
      if (!vendor) {
        throw new VendorProfileError("NOT_FOUND", "找不到目前登入者的廠商資料。");
      }
      return toProfile(await repository.updateName(vendor.id, trimmedName));
    },
  };
}

export function createInMemoryVendorRepository(initialVendors: Vendor[]): VendorRepository {
  const vendors = new Map(initialVendors.map((vendor) => [vendor.id, structuredClone(vendor)]));
  return {
    async findByUserId(userId) {
      const vendor = [...vendors.values()].find((candidate) => candidate.user_id === userId);
      return vendor ? structuredClone(vendor) : null;
    },
    async updateName(vendorId, name) {
      const vendor = vendors.get(vendorId);
      if (!vendor) {
        throw new VendorProfileError("NOT_FOUND", "找不到廠商資料。");
      }
      vendor.name = name;
      return structuredClone(vendor);
    },
  };
}

const demoVendors: Vendor[] = [
  { id: "vendor_001", user_id: "vendor_user_001", name: "測試餐車甲" },
  { id: "vendor_002", user_id: "vendor_user_002", name: "測試餐車乙" },
];

export const demoVendorRepository = createInMemoryVendorRepository(demoVendors);
