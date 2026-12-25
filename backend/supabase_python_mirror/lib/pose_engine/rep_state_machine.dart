import 'dart:math' as math;
import 'pose_models.dart';

class RepStateMachine {
  final double topThresholdDeg;
  final double bottomThresholdDeg;
  final int debounceFrames;

  RepPhase _stablePhase = RepPhase.start;
  RepPhase _candidatePhase = RepPhase.start;
  int _candidateCount = 0;
  bool _reachedBottom = false;
  int _repCount = 0;

  double _curMinAngle = 999.0;
  double _curMaxLean = 0.0;
  int _curScore = 100;
  String? _curError;
  int? _curStartMs;

  RepStateMachine({
    required this.topThresholdDeg,
    required this.bottomThresholdDeg,
    this.debounceFrames = 3,
  });

  int get repCount => _repCount;
  RepPhase get phase => _stablePhase;

  RepRecord? update({
    required int timestampMs,
    required double primaryAngleDeg,
    required double torsoLeanDeg,
    required int frameScore,
    required String? frameError,
    required bool occluded,
  }) {
    if (occluded) return null; // Freeze state machine when landmarks are blocked

    _curStartMs ??= timestampMs;
    _curMinAngle = math.min(_curMinAngle, primaryAngleDeg);
    _curMaxLean = math.max(_curMaxLean, torsoLeanDeg);
    if (frameScore < _curScore) {
      _curScore = frameScore;
      _curError = frameError;
    }

    final rawPhase = primaryAngleDeg >= topThresholdDeg
        ? RepPhase.start
        : (primaryAngleDeg <= bottomThresholdDeg
            ? RepPhase.bottom
            : (_reachedBottom ? RepPhase.ascending : RepPhase.descending));

    if (rawPhase == _stablePhase) {
      _candidateCount = 0;
      return null;
    }

    if (rawPhase == _candidatePhase) {
      _candidateCount += 1;
    } else {
      _candidatePhase = rawPhase;
      _candidateCount = 1;
    }

    if (_candidateCount < debounceFrames) return null;

    _stablePhase = rawPhase;
    _candidateCount = 0;

    if (rawPhase == RepPhase.bottom) {
      _reachedBottom = true;
      return null;
    }

    if (_reachedBottom && rawPhase == RepPhase.start) {
      _repCount += 1;
      _reachedBottom = false;
      final completed = RepRecord(
        repIndex: _repCount,
        minAngleDeg: _curMinAngle,
        maxTorsoLeanDeg: _curMaxLean,
        score: _curScore,
        errorCode: _curError,
        durationMs: math.max(0, timestampMs - (_curStartMs ?? timestampMs)),
      );
      _curMinAngle = 999.0;
      _curMaxLean = 0.0;
      _curScore = 100;
      _curError = null;
      _curStartMs = timestampMs;
      return completed;
    }
    return null;
  }

  void reset() {
    _stablePhase = RepPhase.start;
    _candidatePhase = RepPhase.start;
    _candidateCount = 0;
    _reachedBottom = false;
    _repCount = 0;
    _curMinAngle = 999.0;
    _curMaxLean = 0.0;
    _curScore = 100;
    _curError = null;
    _curStartMs = null;
  }
}
