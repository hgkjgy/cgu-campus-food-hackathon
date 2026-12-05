import type { Vendor } from "../../../contract";
import { getDb } from "../../shared/db";
import { VendorProfileError, type VendorRepository } from "./profile";

export const pgliteVendorRepository: VendorRepository = {
  async findByUserId(userId) {
    const db = await getDb();
    const { rows } = await db.query<Vendor>(
      "SELECT id, user_id, name FROM vendors WHERE user_id = $1",
      [userId],
    );
    return rows[0] ?? null;
  },

  async updateName(vendorId, name) {
    const db = await getDb();
    const { rows: [vendor] } = await db.query<Vendor>(
      "UPDATE vendors SET name = $2 WHERE id = $1 RETURNING id, user_id, name",
      [vendorId, name],
    );
    if (!vendor) {
      throw new VendorProfileError("NOT_FOUND", "找不到指定廠商。");
    }
    return vendor;
  },
};
