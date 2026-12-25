import 'dart:math' as math;
import 'pose_models.dart';

class JointSide {
  final String label;
  final int shoulder, elbow, wrist, hip, knee, ankle;
  const JointSide(this.label, this.shoulder, this.elbow, this.wrist, this.hip, this.knee, this.ankle);

  static const left = JointSide('L', 11, 13, 15, 23, 25, 27);
  static const right = JointSide('R', 12, 14, 16, 24, 26, 28);
}

double jointAngleDeg(LandmarkPoint a, LandmarkPoint b, LandmarkPoint c) {
  final v1x = a.x - b.x;
  final v1y = a.y - b.y;
  final v2x = c.x - b.x;
  final v2y = c.y - b.y;
  final m1 = math.sqrt(v1x * v1x + v1y * v1y);
  final m2 = math.sqrt(v2x * v2x + v2y * v2y);
  if (m1 < 1e-6 || m2 < 1e-6) return 0.0;
  final cosTheta = ((v1x * v2x + v1y * v2y) / (m1 * m2)).clamp(-1.0, 1.0);
  return math.acos(cosTheta) * 180.0 / math.pi;
}

double torsoLeanDeg(LandmarkPoint shoulder, LandmarkPoint hip) {
  final dx = shoulder.x - hip.x;
  final dy = hip.y - shoulder.y; // image y increases downward
  return (math.atan2(dx, dy).abs()) * 180.0 / math.pi;
}

JointSide selectBestSide(PoseFrame frame, List<int> leftIndices, List<int> rightIndices) {
  double avgVis(List<int> ids) {
    if (ids.isEmpty) return 0.0;
    var sum = 0.0;
    for (final id in ids) {
      sum += frame.byIndex(id)?.visibility ?? 0.0;
    }
    return sum / ids.length;
  }
  return avgVis(rightIndices) > avgVis(leftIndices) ? JointSide.right : JointSide.left;
}
