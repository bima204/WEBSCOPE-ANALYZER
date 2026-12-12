import path from "node:path";
import { createJsonArrayStore } from "@/lib/json-store";
import type { BrandDiscoveryReport } from "@/types/discovery";

const DISCOVERIES_FILE = path.join(process.cwd(), "data", "discoveries.json");

const discoveryStore = createJsonArrayStore<BrandDiscoveryReport>(DISCOVERIES_FILE, 50);

export const listDiscoveries = () => discoveryStore.list();
export const getDiscoveryById = (id: string) => discoveryStore.getById(id);
export const saveDiscovery = (report: BrandDiscoveryReport) => discoveryStore.upsert(report);
export const deleteDiscoveryById = (id: string) => discoveryStore.deleteById(id);
