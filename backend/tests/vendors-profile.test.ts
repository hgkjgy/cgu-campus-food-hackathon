import { describe, expect, it } from "vitest";
import {
  createInMemoryVendorRepository,
  createVendorProfileService,
  VendorProfileError,
} from "../features/vendors/profile";

describe("vendor profile service", () => {
  it("returns only the vendor owned by the authenticated user", async () => {
    const repository = createInMemoryVendorRepository([
      { id: "vendor_001", user_id: "vendor_user_001", name: "測試餐車甲" },
      { id: "vendor_002", user_id: "vendor_user_002", name: "測試餐車乙" },
    ]);
    const service = createVendorProfileService(repository);

    await expect(service.getMe({ id: "vendor_user_002", role: "vendor" })).resolves.toEqual({
      id: "vendor_002",
      name: "測試餐車乙",
    });
  });

  it("updates and reads back the authenticated vendor name", async () => {
    const repository = createInMemoryVendorRepository([
      { id: "vendor_001", user_id: "vendor_user_001", name: "測試餐車甲" },
    ]);
    const service = createVendorProfileService(repository);
    const user = { id: "vendor_user_001", role: "vendor" as const };

    await expect(service.updateMe(user, "  餐車甲更新版  ")).resolves.toEqual({
      id: "vendor_001",
      name: "餐車甲更新版",
    });
    await expect(service.getMe(user)).resolves.toEqual({
      id: "vendor_001",
      name: "餐車甲更新版",
    });
  });

  it("rejects an empty name and non-vendor users", async () => {
    const repository = createInMemoryVendorRepository([
      { id: "vendor_001", user_id: "vendor_user_001", name: "測試餐車甲" },
    ]);
    const service = createVendorProfileService(repository);

    await expect(service.updateMe({ id: "vendor_user_001", role: "vendor" }, "  ")).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    await expect(service.getMe({ id: "student_001", role: "student" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("does not allow a vendor to update another vendor through the service", async () => {
    const repository = createInMemoryVendorRepository([
      { id: "vendor_001", user_id: "vendor_user_001", name: "測試餐車甲" },
      { id: "vendor_002", user_id: "vendor_user_002", name: "測試餐車乙" },
    ]);
    const service = createVendorProfileService(repository);

    await expect(service.updateMe({ id: "vendor_user_001", role: "vendor" }, "餐車乙")).resolves.toEqual({
      id: "vendor_001",
      name: "餐車乙",
    });
    await expect(service.getMe({ id: "vendor_user_002", role: "vendor" })).resolves.toEqual({
      id: "vendor_002",
      name: "測試餐車乙",
    });
  });

  it("exposes typed service errors", () => {
    expect(new VendorProfileError("FORBIDDEN", "禁止操作")).toBeInstanceOf(Error);
  });
});
