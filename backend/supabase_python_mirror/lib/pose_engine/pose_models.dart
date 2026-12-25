/// Pure Dart models (zero Flutter UI dependency) for unit-testable pose processing.
class LandmarkPoint {
  final int index;
  final double x;
  final double y;
  final double z;
  final double visibility;

  const LandmarkPoint({
    required this.index,
    required this.x,
    required this.y,
    this.z = 0.0,
    this.visibility = 1.0,
  });

  LandmarkPoint copyWith({double? x, double? y, double? z, double? visibility}) {
    return LandmarkPoint(
      index: index,
      x: x ?? this.x,
      y: y ?? this.y,
      z: z ?? this.z,
      visibility: visibility ?? this.visibility,
    );
  }
}

class PoseFrame {
  final int timestampMs;
  final List<LandmarkPoint> landmarks;

  const PoseFrame({required this.timestampMs, required this.landmarks});

  LandmarkPoint? byIndex(int idx) {
    if (idx < 0 || idx >= landmarks.length) return null;
    return landmarks[idx];
  }
}

enum LiftType { squat, deadlift, bench, pullup }

enum RepPhase { start, descending, bottom, ascending, occluded }

class RepRecord {
  final int repIndex;
  final double minAngleDeg;
  final double maxTorsoLeanDeg;
  final int score;
  final String? errorCode;
  final int durationMs;

  const RepRecord({
    required this.repIndex,
    required this.minAngleDeg,
    required this.maxTorsoLeanDeg,
    required this.score,
    required this.errorCode,
    required this.durationMs,
  });

  Map<String, dynamic> toJson() => {
        'rep_index': repIndex,
        'primary_angle_min': double.parse(minAngleDeg.toStringAsFixed(2)),
        'torso_lean_max': double.parse(maxTorsoLeanDeg.toStringAsFixed(2)),
        'rep_score': score,
        'error_code': errorCode,
        'duration_ms': durationMs,
      };
}

class EvaluationResult {
  final String activeSide; // 'L' or 'R'
  final double minVisibility;
  final bool occluded;
  final double primaryAngleDeg;
  final double torsoLeanDeg;
  final RepPhase phase;
  final int formScore;
  final String? errorCode;
  final int repCount;
  final RepRecord? completedRep;

  const EvaluationResult({
    required this.activeSide,
    required this.minVisibility,
    required this.occluded,
    required this.primaryAngleDeg,
    required this.torsoLeanDeg,
    required this.phase,
    required this.formScore,
    required this.errorCode,
    required this.repCount,
    this.completedRep,
  });
}
