import 'dart:math' as math;

/// 1€ Filter — Casiez, Roussel & Vogel (ACM CHI 2012)
/// Adaptive speed-based low-pass filter using real timestamp delta `dt`.
class OneEuroFilter {
  OneEuroFilter({
    this.minCutoff = 1.0,
    this.beta = 0.007,
    this.dCutoff = 1.0,
  });

  final double minCutoff;
  final double beta;
  final double dCutoff;

  double? _xPrev;
  double _dxPrev = 0.0;
  double? _tPrev;

  static double _alpha(double cutoff, double dt) {
    final tau = 1.0 / (2.0 * math.pi * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  double filter(double x, double tSec) {
    final tPrev = _tPrev;
    final xPrev = _xPrev;
    if (tPrev == null || xPrev == null) {
      _xPrev = x;
      _dxPrev = 0.0;
      _tPrev = tSec;
      return x;
    }
    final dt = math.max(1e-4, tSec - tPrev);
    final aD = _alpha(dCutoff, dt);
    final dx = (x - xPrev) / dt;
    final dxHat = aD * dx + (1.0 - aD) * _dxPrev;
    final cutoff = minCutoff + beta * dxHat.abs();
    final a = _alpha(cutoff, dt);
    final xHat = a * x + (1.0 - a) * xPrev;

    _xPrev = xHat;
    _dxPrev = dxHat;
    _tPrev = tSec;
    return xHat;
  }

  void reset() {
    _xPrev = null;
    _dxPrev = 0.0;
    _tPrev = null;
  }
}
