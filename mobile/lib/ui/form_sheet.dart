import 'package:material_ui/material_ui.dart';

import '../core/errors.dart';
import '../core/files.dart';
import '../core/format.dart';
import 'common.dart';

enum InputKind { text, multiline, number, choice, date, file }

class Input {
  const Input(
    this.name,
    this.label, {
    this.kind = InputKind.text,
    this.isRequired = true,
    this.initial,
    this.options = const {},
    this.maxLength = 150,
    this.min = 0,
    this.max = 999999,
  });

  final String name, label;
  final InputKind kind;
  final bool isRequired;
  final String? initial;

  /// Value and label, for a choice.
  final Map<String, String> options;
  final int maxLength;
  final int min, max;
}

/// What a person typed. Empty fields are null.
class FormValues {
  FormValues(this._values, this.file);
  final Map<String, String> _values;
  final PickedFile? file;
  String? operator [](String name) {
    final value = _values[name]?.trim() ?? '';
    return value.isEmpty ? null : value;
  }
}

/// Null when the value is fine, else the reason why not.
String? checkInput(Input input, String? value) {
  final text = value?.trim() ?? '';
  if (text.isEmpty) return input.isRequired ? 'Fill this in' : null;
  if (input.kind == InputKind.number) {
    final number = int.tryParse(text);
    if (number == null || number < input.min || number > input.max) {
      return 'Enter ${input.min} to ${input.max}';
    }
  }
  return null;
}

/// Asks for values in a sheet from the bottom. It stays open with everything in
/// it when [onSubmit] fails. Returns true once it has worked.
Future<bool> showFormSheet(
  BuildContext context, {
  required String title,
  required List<Input> inputs,
  required String submitLabel,
  required Future<void> Function(FormValues values) onSubmit,
}) async =>
    await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) =>
          _FormSheet(title: title, inputs: inputs, submitLabel: submitLabel, onSubmit: onSubmit),
    ) ??
    false;

class _FormSheet extends StatefulWidget {
  const _FormSheet({
    required this.title,
    required this.inputs,
    required this.submitLabel,
    required this.onSubmit,
  });
  final String title, submitLabel;
  final List<Input> inputs;
  final Future<void> Function(FormValues values) onSubmit;

  @override
  State<_FormSheet> createState() => _FormSheetState();
}

class _FormSheetState extends State<_FormSheet> {
  final _form = GlobalKey<FormState>();
  late final _values = {for (final input in widget.inputs) input.name: input.initial ?? ''};
  PickedFile? _file;
  String? _error;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _error = null);
    try {
      await widget.onSubmit(FormValues(_values, _file));
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (mounted) setState(() => _error = describeError(error));
    }
  }

  Future<void> _pick(Future<PickedFile?> Function() pick) async {
    try {
      final file = await pick();
      if (file != null && mounted) {
        setState(() {
          _file = file;
          _error = null;
        });
      }
    } catch (error) {
      if (mounted) setState(() => _error = describeError(error));
    }
  }

  Widget _input(Input input) {
    String? check(String? value) => checkInput(input, value);
    final key = Key(input.name);
    final decoration = InputDecoration(
      labelText: input.isRequired ? input.label : '${input.label} (optional)',
      alignLabelWithHint: true,
    );
    return switch (input.kind) {
      InputKind.choice => DropdownButtonFormField<String>(
        key: key,
        isExpanded: true,
        initialValue: input.options.containsKey(input.initial) ? input.initial : null,
        decoration: decoration,
        validator: check,
        items: [
          for (final MapEntry(:key, :value) in input.options.entries)
            DropdownMenuItem(
              value: key,
              child: Text(value, overflow: TextOverflow.ellipsis),
            ),
        ],
        onChanged: (value) => _values[input.name] = value ?? '',
      ),
      InputKind.date => FormField<String>(
        initialValue: input.initial,
        validator: check,
        builder: (field) => InkWell(
          key: key,
          onTap: () async {
            final initial = DateTime.parse(field.value ?? isoDate(DateTime.now()));
            final chosen = await showDatePicker(
              context: context,
              initialDate: initial,
              firstDate: DateTime(initial.year - 1),
              lastDate: DateTime(initial.year + 2),
            );
            if (chosen == null) return;
            field.didChange(isoDate(chosen));
            _values[input.name] = isoDate(chosen);
          },
          child: InputDecorator(
            decoration: decoration.copyWith(
              errorText: field.errorText,
              suffixIcon: const Icon(Icons.event_outlined),
            ),
            child: Text(formatDate(field.value)),
          ),
        ),
      ),
      InputKind.file => Wrap(
        spacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Text(_file?.name ?? '${input.label} (optional):'),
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
      _ => TextFormField(
        key: key,
        initialValue: input.initial,
        decoration: decoration,
        validator: check,
        maxLength: input.kind == InputKind.number ? null : input.maxLength,
        keyboardType: input.kind == InputKind.number ? TextInputType.number : null,
        minLines: input.kind == InputKind.multiline ? 3 : 1,
        maxLines: input.kind == InputKind.multiline ? 8 : 1,
        onChanged: (value) => _values[input.name] = value,
      ),
    };
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
    child: Form(
      key: _form,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(widget.title, style: Theme.of(context).textTheme.titleLarge),
          for (final input in widget.inputs) ...[const SizedBox(height: 16), _input(input)],
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            ),
          const SizedBox(height: 16),
          BusyButton(label: widget.submitLabel, onPressed: _submit),
        ],
      ),
    ),
  );
}
