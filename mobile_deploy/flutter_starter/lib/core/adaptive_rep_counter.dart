import 'dart:math' as math;
import 'biomechanics_rules.dart';

class RepEvent {
  const RepEvent({
    required this.minAngle,
    required this.maxAngle,
    required this.durSec,
    required this.rom,
    required this.isValidTempo,
    required this.isVerySlow,
  });

  final double minAngle;
  final double maxAngle;
  final double durSec;
  final double rom;
  final bool isValidTempo;
  final bool isVerySlow;
}

class CalibrationResult {
  const CalibrationResult({
    required this.mean,
    required this.stdDev,
    required this.sampleCount,
  });

  final double mean;
  final double stdDev;
  final int sampleCount;

  bool get isStable => sampleCount >= 10 && stdDev < 12.0;

  static CalibrationResult compute(List<double> samples) {
    if (samples.isEmpty) {
      return const CalibrationResult(mean: 0, stdDev: 999, sampleCount: 0);
    }
    final mean = samples.reduce((a, b) => a + b) / samples.length;
    final variance = samples
            .map((v) => math.pow(v - mean, 2).toDouble())
            .reduce((a, b) => a + b) /
        samples.length;
    return CalibrationResult(
      mean: mean,
      stdDev: math.sqrt(variance),
      sampleCount: samples.length,
    );
  }
}

class AdaptiveRepCounter {
  AdaptiveRepCounter({this.holdFrames = 3});

  final int holdFrames;
  String _phase = 'up';
  int _holdDown = 0;
  int _holdUp = 0;
  double _startSec = 0;
  double _minA = 999;
  double _maxA = 0;

  void reset() {
    _phase = 'up';
    _holdDown = 0;
    _holdUp = 0;
    _startSec = 0;
    _minA = 999;
    _maxA = 0;
  }

  RepEvent? step(double angle, double tSec, RepRule rule) {
    if (rule.isMaxLockout) {
      if (_phase == 'up') {
        if (angle >= rule.upAngle) {
          _holdDown++;
          if (_holdDown >= holdFrames) {
            _phase = 'lock';
            _startSec = tSec;
            _minA = angle;
            _maxA = angle;
            _holdDown = 0;
            _holdUp = 0;
          }
        } else {
          _holdDown = 0;
        }
      } else {
        _minA = math.min(_minA, angle);
        _maxA = math.max(_maxA, angle);
        if (angle <= rule.downAngle) {
          _holdUp++;
          if (_holdUp >= holdFrames) return _finish(tSec, rule);
        } else {
          _holdUp = 0;
        }
      }
      return null;
    }

    if (_phase == 'up') {
      if (angle <= rule.downAngle) {
        _holdDown++;
        if (_holdDown >= holdFrames) {
          _phase = 'down';
          _startSec = tSec;
          _minA = angle;
          _maxA = angle;
          _holdDown = 0;
          _holdUp = 0;
        }
      } else {
        _holdDown = 0;
      }
    } else {
      _minA = math.min(_minA, angle);
      _maxA = math.max(_maxA, angle);
      if (angle >= rule.upAngle) {
        _holdUp++;
        if (_holdUp >= holdFrames) return _finish(tSec, rule);
      } else {
        _holdUp = 0;
      }
    }
    return null;
  }

  RepEvent? _finish(double tSec, RepRule rule) {
    final durSec = math.max(0.0, tSec - _startSec);
    final rom = _maxA - _minA;
    final ev = RepEvent(
      minAngle: _minA,
      maxAngle: _maxA,
      durSec: durSec,
      rom: rom,
      isValidTempo: durSec * 1000 >= rule.minDurMs,
      isVerySlow: durSec * 1000 > rule.slowWarnMs,
    );
    _phase = 'up';
    _holdDown = 0;
    _holdUp = 0;
    if (rom < rule.minRom) return null;
    return ev;
  }
}
