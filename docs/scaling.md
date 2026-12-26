# Scaling notes: 100,000 fans

The starter is intentionally a single Node.js process. It demonstrates the required behavior but is not yet a 100k-fan deployment.

## First bottlenecks
1. One process owns all WebSocket connections and in-memory fan-out.
2. A single database query per delivery/reconnect can become expensive.
3. AI requests per ball can exhaust provider quota or add cost.
4. Database writes and chat moderation can become bottlenecks.

## Scale-out design
- Run multiple stateless API/WebSocket instances behind a load balancer with WebSocket upgrade support.
- Use Redis Pub/Sub (or Redis Streams) to fan out match events to every instance.
- Use a single sequencer per match (Redis atomic counter, PostgreSQL advisory lock, or partitioned event worker) to allocate `seq`.
- Persist deliveries before publishing. Publish events with idempotency keys.
- Use cursor pagination and indexes on `(matchId, seq)`.
- Cache current score snapshots; periodically reconcile from the append-only ball log.
- Queue AI commentary asynchronously and cache by ball ID. Never wait for AI before broadcasting the ball.
- Apply per-user and per-IP rate limits, moderation timeouts and abuse monitoring.
- Load test 50, 1k, 10k and 100k connections. Measure p50/p95/p99 fan-out latency, event loss, CPU, memory and DB pool saturation.

## Reliability details
For strict replay/live ordering across multiple instances, maintain a per-match event log and a replay watermark. Subscribe to live events first, capture the watermark, replay `(since, watermark]`, then deliver buffered events `> watermark` in sequence order. De-duplicate by sequence number on clients.
