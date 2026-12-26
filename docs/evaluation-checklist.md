# Evaluation checklist

- [x] Health endpoint returns `{ "status": "ok" }`
- [x] Signup/login return JWT and public user
- [x] Fan/admin role stored and enforced on admin simulation
- [x] Match balls stored with unique increasing sequence
- [x] Ball history endpoint supports `since`
- [x] Native WebSocket endpoint and ball messages
- [x] Reconnect replay in sequence order for one process
- [x] Simulator starts on server startup and runs every 3 seconds
- [x] Prediction uniqueness and over-start lock
- [x] Prediction score calculation
- [x] Chat rate limit and moderation response 422
- [x] Ask endpoint uses stored match aggregates and refuses unsupported questions
- [ ] Add comprehensive automated tests for auth, replay races, predictions, chat and scoring
- [ ] Add Redis Pub/Sub for multiple instances
- [ ] Add true player-level batting scorecard and innings lifecycle
- [ ] Add push notifications and offline PWA cache
- [ ] Load test 50 clients and record under-1-second latency
