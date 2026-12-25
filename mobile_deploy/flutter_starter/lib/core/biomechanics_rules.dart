/// Peer-reviewed biomechanics rules mirroring `formlab_main.html`.
enum LiftType { squat, deadlift, bench, latPulldown }

class RepRule {
  const RepRule({
    required this.lift,
    required this.name,
    required this.jointLabel,
    required this.downAngle,
    required this.upAngle,
    required this.isMaxLockout,
    required this.targetMin,
    required this.targetMax,
    required this.minRom,
    required this.minDurMs,
    required this.slowWarnMs,
    required this.citation,
    this.isAngleHeuristic = false,
  });

  final LiftType lift;
  final String name;
  final String jointLabel;
  final double downAngle;
  final double upAngle;
  final bool isMaxLockout;
  final double targetMin;
  final double targetMax;
  final double minRom;
  final int minDurMs;
  final int slowWarnMs;
  final String citation;
  final bool isAngleHeuristic;
}

class BiomechanicsRules {
  static const Map<LiftType, RepRule> byLift = {
    LiftType.squat: RepRule(
      lift: LiftType.squat,
      name: 'Barbell Back Squat',
      jointLabel: 'Góc gối trong',
      downAngle: 100,
      upAngle: 155,
      isMaxLockout: false,
      targetMin: 60,
      targetMax: 100,
      minRom: 50,
      minDurMs: 500, // Schoenfeld et al., 2015 (PubMed 25601394)
      slowWarnMs: 10000,
      citation: 'PMC10143703 (2023) · PMC10987311 (2024)',
    ),
    LiftType.deadlift: RepRule(
      lift: LiftType.deadlift,
      name: 'Barbell Deadlift',
      jointLabel: 'Góc hông',
      downAngle: 115,
      upAngle: 155,
      isMaxLockout: true,
      targetMin: 155,
      targetMax: 185,
      minRom: 38, // CDL Phase 1 hip ROM: 38.3 ± 6.1° (PMC12148905)
      minDurMs: 500,
      slowWarnMs: 10000,
      citation: 'PMC12148905 (2025) · PMC9282110 (2022)',
    ),
    LiftType.bench: RepRule(
      lift: LiftType.bench,
      name: 'Barbell Bench Press',
      jointLabel: 'Góc khuỷu',
      downAngle: 95,
      upAngle: 150,
      isMaxLockout: false,
      targetMin: 75,
      targetMax: 95, // ~90° elbow at chest touch (PMC5968970)
      minRom: 50,
      minDurMs: 500,
      slowWarnMs: 10000,
      citation: 'PMC5968970 (2017)',
    ),
    LiftType.latPulldown: RepRule(
      lift: LiftType.latPulldown,
      name: 'Lat Pulldown',
      jointLabel: 'Góc khuỷu',
      downAngle: 95,
      upAngle: 140,
      isMaxLockout: false,
      targetMin: 45,
      targetMax: 85,
      minRom: 40,
      minDurMs: 500,
      slowWarnMs: 10000,
      citation: 'PMC12452428 (2025) · PMC11667758 (2024)',
      isAngleHeuristic: true,
    ),
  };
}
