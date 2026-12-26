import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/db/index.js";
import { files, platformSettings } from "../../src/db/schema/index.js";
import { S3Driver, type S3Settings } from "../../src/modules/storage/drivers.js";
import { StorageService } from "../../src/modules/storage/storage.service.js";
import { StorageAdminService } from "../../src/modules/storage/storage-admin.service.js";
import { forgetStorageConfig } from "../../src/modules/storage/storage-config.js";
import { createUser, resetDatabase, service, shutdown, type TestUser } from "./harness.js";

let admin: StorageAdminService;
let storage: StorageService;
let user: TestUser;
/** Every bucket the app talks to, by endpoint and name. */
const objects = new Map<string, Buffer<ArrayBuffer>>();
const at = (driver: S3Driver, key: string) => {
  const settings = (driver as unknown as { settings: S3Settings }).settings;
  return `${settings.endpoint}|${settings.bucket}|${key}`;
};

beforeAll(async () => {
  admin = await service(StorageAdminService);
  storage = await service(StorageService);
  vi.spyOn(S3Driver.prototype, "put").mockImplementation(async function (this: S3Driver, key, body) {
    objects.set(at(this, key), Buffer.from(body));
  });
  vi.spyOn(S3Driver.prototype, "get").mockImplementation(async function (this: S3Driver, key) {
    const found = objects.get(at(this, key));
    if (!found) throw Object.assign(new Error("missing"), { name: "NoSuchKey" });
    return found;
  });
  vi.spyOn(S3Driver.prototype, "remove").mockImplementation(async function (this: S3Driver, key) {
    objects.delete(at(this, key));
  });
});

afterAll(async () => {
  vi.restoreAllMocks();
  forgetStorageConfig();
  await shutdown();
});

beforeEach(async () => {
  await resetDatabase();
  forgetStorageConfig();
  objects.clear();
  user = await createUser("Storage Admin");
});

const r2 = (changes: Record<string, unknown> = {}) =>
  ({
    provider: "r2",
    accountId: "a".repeat(32),
    jurisdiction: "default",
    bucket: "receipts-a",
    accessKeyId: "key-id-0001",
    secretAccessKey: "secret-key-0001",
    ...changes,
  }) as Parameters<StorageAdminService["update"]>[0];

const saveFile = () =>
  storage.save(
    user.personal,
    { buffer: Buffer.concat([Buffer.from("%PDF-"), randomBytes(16)]), filename: "receipt.pdf", contentType: "application/pdf" },
    "receipt",
  );

describe("changing the bucket in Admin → Storage", () => {
  it("is refused while files are in the bucket in use, so they keep opening", async () => {
    await admin.update(r2(), user.userId);
    const file = await saveFile();
    for (const change of [{ bucket: "receipts-b" }, { accountId: "b".repeat(32) }, { jurisdiction: "eu" }]) {
      await expect(admin.update(r2(change), user.userId)).rejects.toMatchObject({ status: 409, code: "storage_files_stranded", details: { files: 1 } });
    }
    await expect(
      admin.update(
        {
          provider: "s3",
          endpoint: "https://minio.example.com",
          region: "us-east-1",
          bucket: "receipts-a",
          accessKeyId: "key-id-0001",
          secretAccessKey: "secret-key-0001",
        },
        user.userId,
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect((await storage.read(user.personal, file.id)).file.id).toBe(file.id);
  });

  it("still lets the key and the folder change, and the bucket when it holds no files", async () => {
    await admin.update(r2(), user.userId);
    expect((await admin.update(r2({ bucket: "receipts-b" }), user.userId)).saved?.bucket).toBe("receipts-b");
    const file = await saveFile();
    const view = await admin.update(r2({ bucket: "receipts-b", accessKeyId: "key-id-0002", secretAccessKey: "secret-key-0002", prefix: "new" }), user.userId);
    expect(view.saved).toMatchObject({ accessKeyId: "key-id-0002", prefix: "new" });
    expect((await storage.read(user.personal, file.id)).file.id).toBe(file.id);
  });

  it("can be done by removing the settings first, once the files were copied across", async () => {
    await admin.update(r2(), user.userId);
    const file = await saveFile();
    const [row] = await db.select().from(files).where(eq(files.id, file.id));
    const [key, body] = [...objects].find(([name]) => name.endsWith(row?.storageKey as string)) as [string, Buffer<ArrayBuffer>];
    objects.set(key.replace("receipts-a", "receipts-b"), body);
    await admin.reset(user.userId, true);
    expect(await db.$count(platformSettings)).toBe(0);
    await admin.update(r2({ bucket: "receipts-b" }), user.userId);
    expect((await storage.read(user.personal, file.id)).body.equals(body)).toBe(true);
  });
});
