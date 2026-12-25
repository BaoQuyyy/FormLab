/// Strictly numeric offline outbox queue (zero raw video bytes ever queued).
class OutboxItem {
  final String clientEventId; // UUID v4 idempotency key
  final Map<String, dynamic> payload;
  int attempts;
  DateTime nextRetryAt;

  OutboxItem({
    required this.clientEventId,
    required this.payload,
    this.attempts = 0,
    DateTime? nextRetryAt,
  }) : nextRetryAt = nextRetryAt ?? DateTime.now();

  /// Exponential backoff: 5s -> 30s -> 2m -> 10m (cap)
  static Duration backoffForAttempt(int attempt) {
    switch (attempt) {
      case 0:
      case 1:
        return const Duration(seconds: 5);
      case 2:
        return const Duration(seconds: 30);
      case 3:
        return const Duration(minutes: 2);
      default:
        return const Duration(minutes: 10);
    }
  }
}
