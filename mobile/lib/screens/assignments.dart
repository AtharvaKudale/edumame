import 'package:file_picker/file_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

final _assignmentsProvider =
    FutureProvider.autoDispose<({List<Json> rows, Map<String, String> subjects})>((ref) async {
      await requireSession(ref);
      final (rows, subjects) = await (
        db
            .from('assignments')
            .select(
              'id, title, due_at, published_at, subject_id, '
              'batches!assignments_institute_id_batch_id_fkey(name, courses(name)), '
              'assignment_submissions(enrollment_id)',
            )
            .order('due_at', ascending: false)
            .limit(100),
        ref.watch(subjectNamesProvider.future),
      ).wait;
      return (rows: rows, subjects: subjects);
    });

String _batchName(Json row) =>
    '${row['batches']?['courses']?['name'] ?? ''} ${row['batches']?['name'] ?? ''}';

class AssignmentsScreen extends StatelessWidget {
  const AssignmentsScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Assignments')),
    body: const AssignmentsBody(),
  );
}

class AssignmentsBody extends ConsumerWidget {
  const AssignmentsBody({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isStudent = ref.watch(portalProvider) == Portal.student;
    final timeZone = ref.watch(activeSessionProvider).timeZone;
    return AsyncList(
      provider: _assignmentsProvider,
      refresh: _assignmentsProvider.future,
      builder: (context, data) => [
        if (data.rows.isEmpty) const EmptyNotice('No assignments yet.'),
        for (final row in data.rows)
          Section(
            children: [
              ListTile(
                title: Text(row['title']),
                subtitle: Text(
                  '${data.subjects[row['subject_id']] ?? ''}\n'
                  '${isStudent ? '' : '${_batchName(row)}\n'}'
                  'Due ${formatDateTime(row['due_at'], timeZone)}',
                ),
                trailing: row['published_at'] == null
                    ? const StatusChip('draft')
                    : isStudent
                    ? StatusChip(
                        rowsOf(row['assignment_submissions']).isEmpty
                            ? 'not_handed_in'
                            : 'submitted',
                      )
                    : const Icon(Icons.chevron_right),
                onTap: () => context.push('/assignments/${row['id']}'),
              ),
            ],
          ),
      ],
    );
  }
}

typedef _Assignment = ({
  Json row,
  String? subject,
  List<Json> files,
  List<Json> work,
  List<Json> enrollments,

  /// Parents only learn whether work was handed in, not the work or its marks.
  Set<String> handedIn,
});

final _assignmentProvider = FutureProvider.autoDispose.family<_Assignment, String>((ref, id) async {
  await requireSession(ref);
  final row = await db
      .from('assignments')
      .select('*, batches!assignments_institute_id_batch_id_fkey(name, courses(name))')
      .eq('id', id)
      .single();
  final (subjects, files, work, enrollments) = await (
    ref.watch(subjectNamesProvider.future),
    db
        .from('assignment_attachments')
        .select('id, title, storage_path')
        .eq('assignment_id', id)
        .order('created_at', ascending: true),
    db
        .from('assignment_submissions')
        .select(
          'id, enrollment_id, attempt_no, body, file_name, storage_path, submitted_at, is_late, '
          'assignment_evaluations(marks, feedback, published_at), assignment_returns(comment)',
        )
        .eq('assignment_id', id)
        .order('attempt_no', ascending: false),
    db
        .from('enrollments')
        .select('id, students!inner(full_name, user_id)')
        .eq('batch_id', row['batch_id'])
        .eq('status', 'active'),
  ).wait;
  final handedIn = ref.watch(portalProvider) != Portal.parent
      ? const <Json>[]
      : rowsOf(
          await db.rpc(
            'list_handed_in',
            params: {
              'p_assignment_ids': [id],
            },
          ),
        );
  return (
    row: row,
    subject: subjects[row['subject_id']],
    files: files,
    work: work,
    enrollments: enrollments,
    handedIn: {for (final row in handedIn) row['enrollment_id'] as String},
  );
});

/// One evaluation belongs to one version, so the API may return an object.
Json? _evaluationOf(Json work) {
  final value = work['assignment_evaluations'];
  return value is List ? rowsOf(value).firstOrNull : value as Json?;
}

/// What the teacher wrote when the work came back. Null when it did not.
String? _returnedWith(Json work) {
  final value = work['assignment_returns'];
  final row = value is List ? rowsOf(value).firstOrNull : value as Json?;
  return row?['comment'];
}

/// Every student with their newest work: first what waits for marks, then what is
/// marked or returned, then who has not handed in. Expects the newest work first.
List<({Json enrollment, Json? work})> sortedWork(List<Json> enrollments, List<Json> work) {
  final rows = [
    for (final enrollment in enrollments)
      (
        enrollment: enrollment,
        work: work.where((row) => row['enrollment_id'] == enrollment['id']).firstOrNull,
      ),
  ];
  int rank(Json? work) =>
      work == null ? 2 : (_evaluationOf(work) == null && _returnedWith(work) == null ? 0 : 1);
  String name(Json enrollment) => enrollment['students']['full_name'];
  return rows..sort((a, b) {
    final order = rank(a.work).compareTo(rank(b.work));
    return order != 0 ? order : name(a.enrollment).compareTo(name(b.enrollment));
  });
}

class AssignmentScreen extends ConsumerWidget {
  const AssignmentScreen(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(activeSessionProvider);
    final portal = ref.watch(portalProvider);
    final isStudent = portal == Portal.student;
    void reload() => ref
      ..invalidate(_assignmentProvider(id))
      ..invalidate(_assignmentsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Assignment')),
      body: AsyncList(
        provider: _assignmentProvider(id),
        refresh: _assignmentProvider(id).future,
        builder: (context, data) {
          final row = data.row;
          final own = data.enrollments
              .where((enrollment) => enrollment['students']['user_id'] == session.userId)
              .firstOrNull;
          final isOpen =
              row['allow_late'] == true || DateTime.parse(row['due_at']).isAfter(DateTime.now());
          // The newest work is first. A returned one may come again, also after the due date.
          final isReturned =
              isStudent && data.work.isNotEmpty && _returnedWith(data.work.first) != null;
          return [
            Section(
              title: row['title'],
              padded: true,
              children: [
                if ((row['instructions'] as String?)?.isNotEmpty ?? false) ...[
                  SelectableText(row['instructions']),
                  const SizedBox(height: 12),
                ],
                LabelValue('Subject', data.subject ?? '–'),
                LabelValue('Batch', _batchName(row)),
                LabelValue('Due', formatDateTime(row['due_at'], session.timeZone)),
                LabelValue('Maximum marks', formatNumber(row['max_marks'])),
                LabelValue(
                  'Late work',
                  row['allow_late'] == true ? 'Accepted, marked as late' : 'Not accepted',
                ),
              ],
            ),
            if (data.files.isNotEmpty)
              Section(
                title: 'Attached files',
                children: [
                  for (final file in data.files)
                    _FileTile(bucket: 'learning', path: file['storage_path'], name: file['title']),
                ],
              ),
            if (isStudent) ...[
              for (final work in data.work)
                _OwnVersion(work, maxMarks: row['max_marks'], timeZone: session.timeZone),
              if (own != null && (isOpen || isReturned))
                _HandIn(
                  assignmentId: id,
                  folder: '${session.instituteId}/$id/${own['id']}',
                  onDone: reload,
                )
              else if (!isOpen)
                const EmptyNotice('The due date has passed.'),
            ] else if (portal == Portal.parent)
              for (final enrollment in data.enrollments)
                Section(
                  children: [
                    ListTile(
                      title: Text(enrollment['students']['full_name']),
                      trailing: StatusChip(
                        data.handedIn.contains(enrollment['id']) ? 'submitted' : 'not_handed_in',
                      ),
                    ),
                  ],
                )
            else
              ..._classWork(context, data, session.timeZone, reload),
          ];
        },
      ),
    );
  }

  List<Widget> _classWork(
    BuildContext context,
    _Assignment data,
    String timeZone,
    VoidCallback reload,
  ) => [
    for (final (:enrollment, :work) in sortedWork(data.enrollments, data.work))
      () {
        final evaluation = work == null ? null : _evaluationOf(work);
        return Section(
          children: [
            ListTile(
              title: Text(enrollment['students']['full_name']),
              subtitle: work == null ? null : Text(formatDateTime(work['submitted_at'], timeZone)),
              trailing: work == null
                  ? const StatusChip('not_handed_in')
                  : evaluation == null
                  ? StatusChip(
                      _returnedWith(work) != null
                          ? 'returned'
                          : work['is_late'] == true
                          ? 'late'
                          : 'to_mark',
                    )
                  : Text(
                      '${formatNumber(evaluation['marks'])} of ${formatNumber(data.row['max_marks'])}',
                    ),
              onTap: work == null
                  ? null
                  : () async {
                      final isSaved = await showModalBottomSheet<bool>(
                        context: context,
                        isScrollControlled: true,
                        useSafeArea: true,
                        builder: (_) => _MarkSheet(
                          name: enrollment['students']['full_name'],
                          work: work,
                          maxMarks: data.row['max_marks'],
                        ),
                      );
                      if (isSaved == true) reload();
                    },
            ),
          ],
        );
      }(),
  ];
}

class _FileTile extends StatelessWidget {
  const _FileTile({required this.bucket, required this.path, required this.name});
  final String bucket, path, name;

  @override
  Widget build(BuildContext context) => ListTile(
    leading: const Icon(Icons.attach_file),
    title: Text(name),
    trailing: const Icon(Icons.download_outlined),
    onTap: () => runAction(context, () => openFile(bucket, path, name)),
  );
}

class _OwnVersion extends StatelessWidget {
  const _OwnVersion(this.work, {required this.maxMarks, required this.timeZone});
  final Json work;
  final num maxMarks;
  final String timeZone;

  @override
  Widget build(BuildContext context) {
    final evaluation = _evaluationOf(work);
    return Section(
      title: 'Version ${work['attempt_no']}',
      children: [
        ListTile(
          title: Text('Handed in ${formatDateTime(work['submitted_at'], timeZone)}'),
          subtitle: work['body'] == null ? null : Text(work['body']),
          trailing: work['is_late'] == true ? const StatusChip('late') : null,
        ),
        if (work['storage_path'] != null)
          _FileTile(
            bucket: 'submissions',
            path: work['storage_path'],
            name: work['file_name'] ?? 'File',
          ),
        if (_returnedWith(work) case final comment?)
          ListTile(
            leading: const Icon(Icons.assignment_return_outlined),
            title: const Text('Returned. Hand in a new version.'),
            subtitle: Text(comment),
          ),
        if (evaluation != null)
          ListTile(
            title: Text('Marks: ${formatNumber(evaluation['marks'])} of ${formatNumber(maxMarks)}'),
            subtitle: evaluation['feedback'] == null ? null : Text(evaluation['feedback']),
          ),
      ],
    );
  }
}

class _HandIn extends StatefulWidget {
  const _HandIn({required this.assignmentId, required this.folder, required this.onDone});
  final String assignmentId, folder;
  final VoidCallback onDone;

  @override
  State<_HandIn> createState() => _HandInState();
}

class _HandInState extends State<_HandIn> {
  final _answer = TextEditingController();
  PlatformFile? _file;

  @override
  void dispose() {
    _answer.dispose();
    super.dispose();
  }

  void _show(String text) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _choose() async {
    final file = await FilePicker.pickFile(
      type: FileType.custom,
      allowedExtensions: submissionTypes.keys.toList(),
    );
    if (file == null) return;
    final problem = checkSubmission(file.extension, await file.length());
    if (!mounted) return;
    if (problem != null) return _show(problem);
    setState(() => _file = file);
  }

  Future<void> _submit() async {
    final file = _file;
    final answer = _answer.text.trim();
    if (file == null && answer.isEmpty) return _show('Write an answer or choose a file.');
    final isSent = await runAction(context, () async {
      final path = file == null ? null : await uploadSubmission(file, widget.folder);
      await db.rpc(
        'submit_assignment',
        params: {
          'p_assignment_id': widget.assignmentId,
          'p_body': answer.isEmpty ? null : answer,
          'p_storage_path': path,
          'p_file_name': file?.name.substring(0, file.name.length > 200 ? 200 : file.name.length),
        },
      );
    }, done: 'Handed in');
    if (!isSent || !mounted) return;
    setState(() {
      _file = null;
      _answer.clear();
    });
    widget.onDone();
  }

  @override
  Widget build(BuildContext context) => Section(
    title: 'Hand in your work',
    padded: true,
    children: [
      TextField(
        key: const Key('answer'),
        controller: _answer,
        minLines: 3,
        maxLines: 10,
        maxLength: 20000,
        decoration: const InputDecoration(labelText: 'Answer', alignLabelWithHint: true),
      ),
      const SizedBox(height: 8),
      OutlinedButton.icon(
        icon: const Icon(Icons.attach_file),
        label: Text(_file?.name ?? 'Choose a file', overflow: TextOverflow.ellipsis),
        onPressed: _choose,
      ),
      const SizedBox(height: 4),
      Text(
        'PDF, image or Word, up to 10 MB. The newest version counts.',
        style: Theme.of(context).textTheme.bodySmall,
      ),
      const SizedBox(height: 12),
      BusyButton(label: 'Hand in', onPressed: _submit),
    ],
  );
}

/// A teacher reads the work and gives marks.
class _MarkSheet extends StatefulWidget {
  const _MarkSheet({required this.name, required this.work, required this.maxMarks});
  final String name;
  final Json work;
  final num maxMarks;

  @override
  State<_MarkSheet> createState() => _MarkSheetState();
}

class _MarkSheetState extends State<_MarkSheet> {
  late final Json? _evaluation = _evaluationOf(widget.work);
  late final _marks = TextEditingController(
    text: _evaluation == null ? '' : formatNumber(_evaluation['marks']),
  );
  late final _feedback = TextEditingController(text: _evaluation?['feedback'] ?? '');
  late bool _isPublished = _evaluation == null || _evaluation['published_at'] != null;
  String? _error;

  @override
  void dispose() {
    _marks.dispose();
    _feedback.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final marks = num.tryParse(_marks.text.trim());
    if (marks == null || marks < 0 || marks > widget.maxMarks) {
      return setState(() => _error = 'Enter marks from 0 to ${formatNumber(widget.maxMarks)}');
    }
    setState(() => _error = null);
    final isSaved = await runAction(
      context,
      () => db.rpc(
        'evaluate_submission',
        params: {
          'p_submission_id': widget.work['id'],
          'p_marks': marks,
          'p_feedback': _feedback.text.trim(),
          'p_publish': _isPublished,
        },
      ),
      done: 'Marks saved',
    );
    if (isSaved && mounted) Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(widget.name, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 12),
        if (widget.work['body'] != null) SelectableText(widget.work['body']),
        if (widget.work['storage_path'] != null)
          _FileTile(
            bucket: 'submissions',
            path: widget.work['storage_path'],
            name: widget.work['file_name'] ?? 'File',
          ),
        const SizedBox(height: 16),
        TextField(
          key: const Key('marks'),
          controller: _marks,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: InputDecoration(
            labelText: 'Marks of ${formatNumber(widget.maxMarks)}',
            errorText: _error,
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _feedback,
          minLines: 2,
          maxLines: 6,
          decoration: const InputDecoration(labelText: 'Feedback'),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Show the marks to the student'),
          value: _isPublished,
          onChanged: (value) => setState(() => _isPublished = value),
        ),
        const SizedBox(height: 8),
        BusyButton(label: 'Save marks', onPressed: _save),
      ],
    ),
  );
}
