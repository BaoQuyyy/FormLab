import 'dart:math' as math;

class _LowPassFilter {
  double _alpha = 0.5;
  double? _lastRaw;
  double? _lastFiltered;

  void setAlpha(double a) {
    _alpha = a.clamp(0.001, 1.0);
  }

  double filter(double value) {
    if (_lastFiltered == null) {
      _lastFiltered = value;
      _lastRaw = value;
      return value;
    }
    _lastFiltered = _alpha * value + (1.0 - _alpha) * _lastFiltered!;
    _lastRaw = value;
    return _lastFiltered!;
  }

  bool get hasLast => _lastRaw != null;
  double get lastRaw => _lastRaw ?? 0.0;

  void reset() {
    _lastRaw = null;
    _lastFiltered = null;
  }
}

class OneEuroFilter {
  final double minCutoff;
  final double beta;
  final double dCutoff;
  final _LowPassFilter _x = _LowPassFilter();
  final _LowPassFilter _dx = _LowPassFilter();
  double? _lastTimeSec;

  OneEuroFilter({
    this.minCutoff = 1.2,
    this.beta = 0.05,
    this.dCutoff = 1.0,
  });

  double _alpha(double cutoff, double dt) {
    final tau = 1.0 / (2.0 * math.pi * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  double filter(double value, double timestampSec) {
    if (_lastTimeSec == null) {
      _lastTimeSec = timestampSec;
      _dx.filter(0.0);
      return _x.filter(value);
    }
    final dt = (timestampSec - _lastTimeSec!).clamp(1.0 / 120.0, 0.25);
    _lastTimeSec = timestampSec;

    final dValue = _x.hasLast ? (value - _x.lastRaw) / dt : 0.0;
    final edValue = _dx.filter(dValue);
    final cutoff = minCutoff + beta * edValue.abs();

    _x.setAlpha(_alpha(cutoff, dt));
    _dx.setAlpha(_alpha(dCutoff, dt));
    return _x.filter(value);
  }

  void reset() {
    _x.reset();
    _dx.reset();
    _lastTimeSec = null;
  }
}
