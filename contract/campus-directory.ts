import { z } from "zod";
import { locationSchema, vendorSchema } from "./entities";

export const campusDirectorySchema = z.strictObject({
  vendors: z.array(vendorSchema.pick({ id: true, name: true })),
  locations: z.array(locationSchema),
});

export type CampusDirectory = z.infer<typeof campusDirectorySchema>;
