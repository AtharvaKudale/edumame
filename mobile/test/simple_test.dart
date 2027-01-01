import 'package:edumame/core/session.dart';
import 'package:edumame/screens/home.dart';
import 'package:edumame/screens/how_it_works.dart';
import 'package:edumame/ui/common.dart';
import 'package:edumame/ui/theme.dart';
import 'package:edumame/ui/to_do.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  Future<void> show(WidgetTester tester, Widget child, Brightness brightness) => tester.pumpWidget(
    MaterialApp(
      theme: appTheme(brightness),
      home: Scaffold(body: ListView(children: [child])),
    ),
  );

  testWidgets('late things come first, and each one can be opened', (tester) async {
    final opened = <String>[];
    await show(
      tester,
      ToDoSection([
        ...countedToDo(1, 'thing', 'things', note: 'Soon', onTap: () => opened.add('soon')),
        ...countedToDo(0, 'nothing', 'nothings', note: '', onTap: () {}),
        ...countedToDo(
          2,
          'bill',
          'bills',
          note: 'Pay',
          onTap: () => opened.add('bills'),
          isLate: true,
        ),
      ]),
      Brightness.light,
    );
    expect(find.byType(ListTile), findsNWidgets(2));
    expect(find.text('Late: Pay'), findsOneWidget);
    expect(
      tester.getTopLeft(find.text('2 bills')).dy,
      lessThan(tester.getTopLeft(find.text('1 thing')).dy),
    );
    await tester.tap(find.text('2 bills'));
    expect(opened, ['bills']);
  });

  testWidgets('an empty list says so', (tester) async {
    await show(tester, const ToDoSection([]), Brightness.dark);
    expect(find.text('All done. Nothing waits for you.'), findsOneWidget);
  });

  for (final brightness in Brightness.values) {
    testWidgets('states can be read in ${brightness.name} colors', (tester) async {
      await show(
        tester,
        const Column(
          children: [
            StatusChip('paid'),
            StatusChip('pending'),
            StatusChip('overdue'),
            StatusChip('draft'),
          ],
        ),
        brightness,
      );
      await expectLater(tester, meetsGuideline(textContrastGuideline));
    });
  }

  test('open work leaves out other batches and work that was handed in', () {
    final student = <String, dynamic>{
      'enrollments': [
        {'id': 'e1', 'batch_id': 'b1', 'status': 'active'},
        {'id': 'e2', 'batch_id': 'b2', 'status': 'completed'},
      ],
    };
    Map<String, dynamic> work(String id, String batch, [List<String> by = const []]) => {
      'id': id,
      'batch_id': batch,
      'assignment_submissions': [
        for (final enrollment in by) {'enrollment_id': enrollment},
      ],
    };
    final open = openWork(student, [
      work('open', 'b1', ['other']),
      work('done', 'b1', ['e1']),
      work('old batch', 'b2'),
    ]);
    expect(open.map((row) => row['id']), ['open']);
  });

  test('every role has steps', () {
    for (final portal in Portal.values) {
      expect(flowsOf(portal), isNotEmpty);
    }
  });
}
