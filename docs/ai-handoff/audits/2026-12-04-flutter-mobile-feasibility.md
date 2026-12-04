# Mobile app with Flutter: feasibility (4 Dec 2026)

The owner asked: "If we turned all this into a Flutter mobile app for iOS and Android, could we do it and finish this month, since we already have all the logic?"

This is a read-only code study. It is not a decision; the owner chooses the option.

## Verdict

- **A full Flutter app cannot be finished in December.**
- **Something can ship to TestFlight and Play internal testing this month:**
  - a native wrapper around the web app; or
  - with two or three engineers, a narrow Flutter app.
- **A public store release is realistic in January.** First-review risk and the holiday slowdown at both stores push it past December.

## What "we already have the logic" means in the code

**Already reusable by a mobile client:**

- Data and permissions sit behind APIs that use bearer tokens:
  - `apps/api`: about 291 routes;
  - `apps/q-api`: about 140 routes.
- Both read Supabase access tokens from `Authorization: Bearer` (`apps/api/src/security/supabase-authenticator.ts`). A Flutter client using `supabase_flutter` can call them directly.

**Not reusable as it stands:**

- **The web app's own server code** (`apps/web/src`, about 297k lines) holds real behaviour:
  - 92 `"use server"` files and 84 `*actions.ts` files;
  - 49 Next route handlers.
- **Q's web endpoints are Next routes, not q-api endpoints:** `apps/web/app/api/` q-ask, q-navigate, q-choose, q-arrival, q-ui-acts, q-room, q-speech, q-pitch-qa and onboarding-say.
  - For example, `q-ask` calls `askQAction` in `apps/web/src/features/q/actions.ts`.
- **The voice and stream relays are also Next routes:** `q-voice-live`, `q-voice-duplex` and `q-stream`.
- **Voice runs in the browser:** WebRTC to the live voice provider in `features/voice/live/*` and `provider/duplex-line.ts`, about 16k lines. It must be ported with `flutter_webrtc`, and iOS audio-session handling adds risk.
- **There are about 90 user screens to rebuild,** out of 123 non-dev pages. Admin stays on the web.
- **There are about 2,058 lines of `--cq-*` design tokens** to turn into a Flutter theme.
- **Push notifications are web push (VAPID) only.** Mobile needs FCM and APNs, plus a device-registration endpoint.
- **No OpenAPI export exists** from `packages/contracts` (Zod 4, about 49k lines). An export is needed to generate Dart models.

## Store requirements

- **Sign in with Apple is missing.** Apple requires it because Google sign-in is offered.
- **In-app account deletion already exists** (data rights).
- **Subscriptions:** don't sell inside the iOS app. Keep checkout on the web and hide pricing in the app.
- **Apple review:**
  - a thin web wrapper risks rejection under guideline 4.2 (minimum functionality);
  - reviewers need a demo account.
- **Google Play:** a new _personal_ developer account needs 14 days of closed testing with 12 testers. An organisation account avoids this but needs identity verification.

## Options

| Option                                                                                                                                 | Effort (engineer-weeks) | Notes                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------- |
| 1. Full Flutter rewrite of about 90 screens                                                                                            | 30–45                   | Two front-ends to keep in step; voice parity is the hardest part                  |
| 2. Flutter MVP: sign-in (Google and Apple), Discover feed, company profile, Q chat (streaming), voice and push; the rest opens the web | 8–12                    | Needs the API gaps below first; TestFlight late Dec only with 2–3 people          |
| 3. Native wrapper (Capacitor or a Flutter WebView) around the web app, with native push, Apple sign-in and microphone permission       | 2–4                     | Fastest; risk of rejection under 4.2; WebRTC inside an iOS web view needs testing |

## Needed first, whichever option is chosen

1. Move the Q Next routes and server actions behind q-api `/v1` bearer endpoints, including the voice and stream relays.
2. Add Sign in with Apple through Supabase.
3. Add mobile push: device registration, plus FCM and APNs in workers.
4. Add an OpenAPI or JSON Schema export from `packages/contracts`.
5. Serve images and PDFs from api through signed URLs instead of Next routes.
6. Hide pricing and checkout on iOS.
7. Set up universal links and app links.

Items 1 and 3 touch shared contracts and Q orchestration, so they need one owner (CLAUDE.md, parallel lanes).

## Recommendation

- **December:** close gaps 1–3 and ship option 3 to TestFlight and Play internal testing.
- **January–February:** build option 2 as the real native app, starting with the investor feed, Q chat and voice.
- **Decide early:** register the Play developer account as an organisation account.
