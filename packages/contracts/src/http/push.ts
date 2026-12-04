import { z } from "zod";

/**
 * Web Push and notification settings (AUTO, ADR 0030).
 *
 *   GET  /v1/push/key                   the VAPID public key (or null: push off)
 *   PUT  /v1/push/subscription          this device subscribes
 *   POST /v1/push/subscription/remove   this device unsubscribes
 *   GET  /v1/notifications/settings     push / email on or off, device count
 *   PUT  /v1/notifications/settings     change them
 *
 * A subscription's endpoint is a capability URL; the API takes it and never
 * gives it back.
 */

export const PUSH_KEY_PATH = "/v1/push/key" as const;
export const PUSH_SUBSCRIPTION_PATH = "/v1/push/subscription" as const;
export const PUSH_SUBSCRIPTION_REMOVE_PATH =
  "/v1/push/subscription/remove" as const;
export const NOTIFICATION_SETTINGS_PATH = "/v1/notifications/settings" as const;

export const PushKeyDtoSchema = z
  .object({ publicKey: z.string().max(100).nullable() })
  .strict();
export type PushKeyDto = z.infer<typeof PushKeyDtoSchema>;

const Base64Url = z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/);

export const PushSubscriptionRequestSchema = z
  .object({
    endpoint: z
      .string()
      .url()
      .max(1_000)
      .refine((value) => value.startsWith("https://"), "https only"),
    keys: z
      .object({
        p256dh: Base64Url.min(40).max(200),
        auth: Base64Url.min(16).max(64),
      })
      .strict(),
    /**
     * Every browser's PushSubscription.toJSON() carries this (null when the
     * subscription does not expire). Refusing it as an unknown key refused
     * every real subscription (live 2026-10-01: "This browser's push
     * subscription isn't usable"). Accepted and not stored.
     */
    expirationTime: z.number().nonnegative().nullable().optional(),
  })
  .strict();
export type PushSubscriptionRequest = z.infer<
  typeof PushSubscriptionRequestSchema
>;

export const PushUnsubscribeRequestSchema = z
  .object({ endpoint: z.string().url().max(1_000) })
  .strict();
export type PushUnsubscribeRequest = z.infer<
  typeof PushUnsubscribeRequestSchema
>;

export const NotificationSettingsDtoSchema = z
  .object({
    push: z.boolean(),
    email: z.boolean(),
    /** Devices with push on for this person. */
    devices: z.number().int().min(0),
    /** Whether Capital Q can send pushes at all (VAPID configured). */
    pushAvailable: z.boolean(),
  })
  .strict();
export type NotificationSettingsDto = z.infer<
  typeof NotificationSettingsDtoSchema
>;

export const NotificationSettingsRequestSchema = z
  .object({ push: z.boolean(), email: z.boolean() })
  .strict();
export type NotificationSettingsRequest = z.infer<
  typeof NotificationSettingsRequestSchema
>;

/**
 * Native app push (mobile groundwork, 2026-12-04; Flutter feasibility audit
 * gap 3). Beside Web Push, a signed-in person registers their own installed
 * app's device token:
 *
 *   POST   /v1/push/devices       register or refresh this install's token
 *   DELETE /v1/push/devices/:id   unregister one of their own devices
 *
 * Registering the same token again is the same device (200, same id);
 * a new token is a new device (201). The token is a capability for
 * reaching the device: the API takes it and never gives it back. Another
 * person's device and a missing one are the same 404.
 */
export const PUSH_DEVICES_PATH = "/v1/push/devices" as const;
export const PUSH_DEVICE_PATH = "/v1/push/devices/:deviceId" as const;

/** Platform and provider are short reference codes, not enums in the DB. */
export const PushDevicePlatformSchema = z.enum(["ios", "android"]);
export type PushDevicePlatform = z.infer<typeof PushDevicePlatformSchema>;
export const PushDeviceProviderSchema = z.enum(["fcm", "apns"]);
export type PushDeviceProvider = z.infer<typeof PushDeviceProviderSchema>;

export const PushDeviceRegisterRequestSchema = z
  .object({
    platform: PushDevicePlatformSchema,
    provider: PushDeviceProviderSchema,
    // FCM registration tokens (~160-200 chars, [A-Za-z0-9_:-]) and APNs
    // device tokens (64 hex). Bounded well under a btree key's limit.
    token: z
      .string()
      .min(16)
      .max(1_024)
      .regex(/^[A-Za-z0-9_:.-]+$/),
    appVersion: z
      .string()
      .min(1)
      .max(40)
      .regex(/^[A-Za-z0-9.+_-]+$/)
      .nullable()
      .optional(),
  })
  .strict()
  // APNs reaches Apple devices only; FCM serves both platforms.
  .refine((value) => value.provider !== "apns" || value.platform === "ios", {
    message: "apns is only for ios",
    path: ["provider"],
  });
export type PushDeviceRegisterRequest = z.infer<
  typeof PushDeviceRegisterRequestSchema
>;

export const PushDeviceParamsSchema = z
  .object({ deviceId: z.string().uuid() })
  .strict();

export const PushDeviceDtoSchema = z
  .object({
    id: z.string().uuid(),
    platform: PushDevicePlatformSchema,
    provider: PushDeviceProviderSchema,
    appVersion: z.string().max(40).nullable(),
    createdAt: z.string().datetime({ offset: true }),
    lastSeenAt: z.string().datetime({ offset: true }),
  })
  .strict();
export type PushDeviceDto = z.infer<typeof PushDeviceDtoSchema>;
