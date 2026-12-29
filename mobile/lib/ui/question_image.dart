import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/session.dart';

/// The database gives the path only while this person may see the picture.
final _imageProvider = FutureProvider.autoDispose.family<String, String>((ref, id) async {
  await requireSession(ref);
  final path = await db.rpc('question_image', params: {'p_question_id': id}) as String;
  return db.storage.from('questions').createSignedUrl(path, 3600);
});

class QuestionImage extends ConsumerWidget {
  const QuestionImage(this.id, {super.key, required this.number});
  final String id;
  final int number;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final url = ref.watch(_imageProvider(id));
    final retry = TextButton.icon(
      icon: const Icon(Icons.refresh),
      label: const Text('Load the picture again'),
      onPressed: () => ref.invalidate(_imageProvider(id)),
    );
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: url.when(
        loading: () => const LinearProgressIndicator(),
        error: (_, _) => retry,
        data: (url) => ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 360),
          // Pictures are often black lines without a background.
          child: ColoredBox(
            color: Colors.white,
            child: InteractiveViewer(
              child: Image.network(
                url,
                fit: BoxFit.contain,
                semanticLabel: 'Picture for question $number',
                errorBuilder: (_, _, _) => retry,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
