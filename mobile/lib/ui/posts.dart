import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import 'common.dart';

/// One message in a ticket or discussion.
class PostCard extends ConsumerWidget {
  const PostCard(this.post, {super.key, this.badge, this.bucket});
  final Json post;
  final String? badge, bucket;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timeZone = ref.watch(activeSessionProvider).timeZone;
    final path = post['storage_path'] as String?;
    return Section(
      padded: true,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(post['author_name'], style: const TextStyle(fontWeight: FontWeight.w600)),
            if (badge != null) StatusChip(badge!),
            Text(
              formatDateTime(post['created_at'], timeZone),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
        const SizedBox(height: 8),
        SelectableText(post['body']),
        if (path != null && bucket != null)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              icon: const Icon(Icons.download_outlined),
              label: const Text('Open the file'),
              onPressed: () => runAction(context, () => openFile(bucket!, path, 'Attachment')),
            ),
          ),
      ],
    );
  }
}

class ReplyBox extends StatefulWidget {
  const ReplyBox({super.key, required this.onSend, this.canAttach = false, this.hint});
  final Future<void> Function(String body, PickedFile? file) onSend;
  final bool canAttach;
  final String? hint;

  @override
  State<ReplyBox> createState() => _ReplyBoxState();
}

class _ReplyBoxState extends State<ReplyBox> {
  final _body = TextEditingController();
  PickedFile? _file;

  @override
  void dispose() {
    _body.dispose();
    super.dispose();
  }

  Future<void> _pick(Future<PickedFile?> Function() pick) => runAction(context, () async {
    final file = await pick();
    if (file != null && mounted) setState(() => _file = file);
  });

  Future<void> _send() async {
    final body = _body.text.trim();
    if (body.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Write a reply.')));
      return;
    }
    final isSent = await runAction(context, () => widget.onSend(body, _file), done: 'Reply sent');
    if (!isSent || !mounted) return;
    setState(() {
      _body.clear();
      _file = null;
    });
  }

  @override
  Widget build(BuildContext context) => Section(
    title: 'Reply',
    padded: true,
    children: [
      TextField(
        key: const Key('reply'),
        controller: _body,
        minLines: 2,
        maxLines: 8,
        maxLength: 5000,
        decoration: InputDecoration(
          labelText: 'Text',
          helperText: widget.hint,
          alignLabelWithHint: true,
        ),
      ),
      if (widget.canAttach)
        Wrap(
          spacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            if (_file != null) Text(_file!.name),
            TextButton.icon(
              icon: const Icon(Icons.photo_camera_outlined),
              label: const Text('Take a photo'),
              onPressed: () => _pick(takePhoto),
            ),
            TextButton.icon(
              icon: const Icon(Icons.attach_file),
              label: const Text('Choose a file'),
              onPressed: () => _pick(choosePhotoOrPdf),
            ),
          ],
        ),
      BusyButton(label: 'Send', onPressed: _send),
    ],
  );
}
