import {
  GATEQ_OWN_GATEWAY_PATH,
  GATEQ_OWN_GATEWAY_POLICY_PATH,
  GATEQ_PUBLIC_GATEWAY_ME_PATH,
  GatewayApplicantMeDtoSchema,
  OwnGatewayDtoSchema,
  OwnGatewayPolicyDtoSchema,
} from "@capital-q/contracts";

import { call, type ApiSession } from "./request.js";

/**
 * GateQ page reads (mobile page loaders item 15, 5 Dec 2026). Kept in its
 * own module so a browser bundle never carries the policy schema.
 */

/** `GET /v1/gateq/own-gateway`: their organisation's gateway, chosen by the API. */
export function getOwnGateway(session: ApiSession) {
  return call(session, "GET", GATEQ_OWN_GATEWAY_PATH, OwnGatewayDtoSchema);
}

/** `GET /v1/gateq/own-gateway/policy`: its policy and their mandate in words. */
export function getOwnGatewayPolicy(session: ApiSession) {
  return call(
    session,
    "GET",
    GATEQ_OWN_GATEWAY_POLICY_PATH,
    OwnGatewayPolicyDtoSchema,
  );
}

/** `GET /v1/gateq/public/:publicId/me`: their form's prefill and whether they applied. */
export function getGatewayApplicantMe(
  session: ApiSession,
  gatewayPublicId: string,
) {
  return call(
    session,
    "GET",
    GATEQ_PUBLIC_GATEWAY_ME_PATH.replace(
      ":publicId",
      encodeURIComponent(gatewayPublicId),
    ),
    GatewayApplicantMeDtoSchema,
  );
}
