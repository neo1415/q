import type { FastifyInstance } from "fastify";

import {
  createProblemDetails,
  NOTIFICATION_SETTINGS_PATH,
  NotificationSettingsDtoSchema,
  parseContract,
  PROBLEM_CONTENT_TYPE,
  PUSH_DEVICE_PATH,
  PUSH_DEVICES_PATH,
  PushDeviceDtoSchema,
  PushDeviceParamsSchema,
  PushDeviceRegisterRequestSchema,
  PUSH_KEY_PATH,
  PUSH_SUBSCRIPTION_PATH,
  PUSH_SUBSCRIPTION_REMOVE_PATH,
  PushKeyDtoSchema,
  PushSubscriptionRequestSchema,
  PushUnsubscribeRequestSchema,
} from "@capital-q/contracts";
import type {
  PushDeviceStore,
  PushSubscriptionStore,
} from "@capital-q/communication";

import {
  getActorContext,
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * Web Push and notification settings (AUTO, ADR 0030). A person subscribes
 * and unsubscribes their own device and sets their own channels; the
 * endpoint they send is never returned. The public VAPID key is not a
 * secret but is still served to signed-in people only.
 */

export type PushRoutesDependencies = ActorContextDependencies & {
  readonly subscriptions: PushSubscriptionStore;
  readonly publicKey: string | null;
  /** Native app device tokens (mobile groundwork). Absent: no device routes. */
  readonly devices?: PushDeviceStore | undefined;
};

export function registerPushRoutes(
  app: FastifyInstance,
  dependencies: PushRoutesDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  const { subscriptions, publicKey, devices } = dependencies;

  app.get(PUSH_KEY_PATH, { onRequest: withContext }, (_request, reply) => {
    void reply.header("Cache-Control", "no-store");
    return PushKeyDtoSchema.parse({ publicKey });
  });

  app.put(
    PUSH_SUBSCRIPTION_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const input = parseContract(
        PushSubscriptionRequestSchema,
        request.body,
        "The push subscription is not valid.",
      );
      const agent = request.headers["user-agent"];
      await subscriptions.subscribe(getActorContext(request), {
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh.replace(/=+$/, ""),
        auth: input.keys.auth.replace(/=+$/, ""),
        userAgent: typeof agent === "string" ? agent : null,
      });
      return reply.status(204).header("Cache-Control", "no-store").send();
    },
  );

  app.post(
    PUSH_SUBSCRIPTION_REMOVE_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const input = parseContract(
        PushUnsubscribeRequestSchema,
        request.body,
        "The request is not valid.",
      );
      await subscriptions.unsubscribe(getActorContext(request), input.endpoint);
      return reply.status(204).header("Cache-Control", "no-store").send();
    },
  );

  app.get(
    NOTIFICATION_SETTINGS_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const settings = await subscriptions.settings(getActorContext(request));
      void reply.header("Cache-Control", "no-store");
      return NotificationSettingsDtoSchema.parse({
        ...settings,
        pushAvailable: publicKey !== null,
      });
    },
  );
  if (devices !== undefined) {
    // Native app push: a person registers and unregisters their own
    // installed app. Tenant and user come from the resolved context only;
    // the token goes in and never comes back.
    app.post(
      PUSH_DEVICES_PATH,
      { onRequest: withContext },
      async (request, reply) => {
        const input = parseContract(
          PushDeviceRegisterRequestSchema,
          request.body,
          "The device registration is not valid.",
        );
        const device = await devices.register(getActorContext(request), {
          platform: input.platform,
          provider: input.provider,
          token: input.token,
          appVersion: input.appVersion ?? null,
        });
        return reply
          .status(device.created ? 201 : 200)
          .header("Cache-Control", "no-store")
          .send(
            PushDeviceDtoSchema.parse({
              id: device.id,
              platform: device.platform,
              provider: device.provider,
              appVersion: device.appVersion,
              createdAt: device.createdAt.toISOString(),
              lastSeenAt: device.lastSeenAt.toISOString(),
            }),
          );
      },
    );

    app.delete(
      PUSH_DEVICE_PATH,
      { onRequest: withContext },
      async (request, reply) => {
        const params = PushDeviceParamsSchema.safeParse(request.params);
        // Not theirs, missing, or not even an id: the same 404.
        const removed =
          params.success &&
          (await devices.unregister(
            getActorContext(request),
            params.data.deviceId,
          ));
        if (!removed) {
          const problem = createProblemDetails({
            code: "RESOURCE_NOT_FOUND",
            requestId: request.id,
            detail: "No such device.",
          });
          return reply
            .status(problem.status)
            .type(PROBLEM_CONTENT_TYPE)
            .header("Cache-Control", "no-store")
            .send(problem);
        }
        return reply.status(204).header("Cache-Control", "no-store").send();
      },
    );
  }
}
