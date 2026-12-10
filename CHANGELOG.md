## v1.8.0 — Self-hosted free Coturn TURN relay
- Add Windows 11 Coturn Docker Compose server and automated public-IP registration.
- Issue short-lived Coturn REST credentials from LANTERN using TURN_SHARED_SECRET.
- Keep OBS/RTMP out of the browser screen-share WebRTC flow.

# Changelog

## 1.7.0 - 2026-12-10
- Switched the live broadcast flow to browser screen sharing with WebRTC peer-to-peer delivery.
- Removed OBS, RTMP, stream-key, MediaMTX and HLS dependencies from active live UI/API paths.
- Kept authenticated signaling, viewer presence, live chat SSE and floating chat overlays.
- Kept the 15 free LANTERN creator spawn-effect rewards and viewer-side visual overlays.
- Legacy non-WebRTC live sessions are closed during upgrade.

## 1.6.0
- Added 15 free LANTERN follower milestone spawn-effect rewards.
- Persisted creator reward unlocks and selected effect preferences.
- Added profile, reward collection, preview, and selection UI.
- Snapshot selected reward into new live sessions and show it on the LANTERN viewer player.
- Clarified that the effects are LANTERN overlays, not native Roblox inventory items.

## 1.5.0
- Earlier release used OBS Studio RTMP and MediaMTX/HLS. Replaced by browser screen sharing in 1.7.0.
