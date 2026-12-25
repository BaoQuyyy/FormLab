import 'package:flutter/material.dart';
import 'core/biomechanics_rules.dart';
import 'core/one_euro_filter.dart';
import 'core/adaptive_rep_counter.dart';

void main() => runApp(const FormLabApp());

class FormLabApp extends StatelessWidget {
  const FormLabApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'FormLab',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: const Color(0xFFF5F5F7),
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFC93B2B),
          brightness: Brightness.light,
        ),
      ),
      home: const FormLabHome(),
    );
  }
}

class FormLabHome extends StatefulWidget {
  const FormLabHome({super.key});

  @override
  State<FormLabHome> createState() => _FormLabHomeState();
}

class _FormLabHomeState extends State<FormLabHome> {
  LiftType _selected = LiftType.squat;
  final OneEuroFilter _filter = OneEuroFilter(minCutoff: 1.0, beta: 0.007, dCutoff: 1.0);
  final AdaptiveRepCounter _counter = AdaptiveRepCounter();
  int _reps = 0;

  @override
  void dispose() {
    _filter.reset();
    _counter.reset();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final rule = BiomechanicsRules.byLift[_selected]!;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text('FormLab', style: TextStyle(fontWeight: FontWeight.w600)),
      ),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            DropdownButtonFormField<LiftType>(
              value: _selected,
              decoration: const InputDecoration(
                labelText: 'Bài tập',
                filled: true,
                fillColor: Colors.white,
                border: OutlineInputBorder(borderSide: BorderSide.none),
              ),
              items: LiftType.values
                  .map((l) => DropdownMenuItem(
                        value: l,
                        child: Text(BiomechanicsRules.byLift[l]!.name),
                      ))
                  .toList(),
              onChanged: (v) {
                if (v == null) return;
                setState(() {
                  _selected = v;
                  _reps = 0;
                  _filter.reset();
                  _counter.reset();
                });
              },
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(22),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Rep: $_reps', style: const TextStyle(fontSize: 32, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  Text('${rule.jointLabel}: ${rule.downAngle.round()}° ↔ ${rule.upAngle.round()}° · ROM ≥ ${rule.minRom.round()}°'),
                  const SizedBox(height: 6),
                  Text('Nguồn: ${rule.citation}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
