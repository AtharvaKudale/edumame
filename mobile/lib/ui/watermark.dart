import 'dart:async';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/session.dart';

/// Name and address of a student or parent, for the picture of a video. Null for staff.
String? viewerMark(Session session) => session.roles.every(const {'student', 'parent'}.contains)
    ? '${session.name}, ${session.email ?? session.userId.substring(0, 8)}'
    : null;

/// Moves the name and address of the viewer over a video, so that a recording with
/// another camera shows whose account it was. Staff see the plain picture.
class Watermarked extends ConsumerWidget {
  const Watermarked({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) =>
      MovingText(viewerMark(ref.watch(activeSessionProvider)), child: child);
}

class MovingText extends StatefulWidget {
  const MovingText(this.text, {super.key, required this.child});
  final String? text;
  final Widget child;

  @override
  State<MovingText> createState() => _MovingTextState();
}

class _MovingTextState extends State<MovingText> {
  final _random = Random();
  Alignment _place = const Alignment(-0.8, -0.7);
  late final Timer _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 7), (_) {
      setState(
        () =>
            _place = Alignment(_random.nextDouble() * 1.8 - 0.9, _random.nextDouble() * 1.8 - 0.9),
      );
    });
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.passthrough,
    children: [
      widget.child,
      if (widget.text case final text?)
        Positioned.fill(
          child: IgnorePointer(
            child: ExcludeSemantics(
              child: Align(
                alignment: _place,
                child: Text(
                  text,
                  key: const Key('watermark'),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0x80FFFFFF),
                    shadows: [Shadow(blurRadius: 2, color: Color(0xCC000000))],
                  ),
                ),
              ),
            ),
          ),
        ),
    ],
  );
}
