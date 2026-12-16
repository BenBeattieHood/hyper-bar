import { FileSpreadsheet, FileUp, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { inputFileFromCsv, inputFileFunctionProblem } from '../../lib/inputFiles';
import type { InputFile } from '../../lib/model';

/** An example CSV that parsed, waiting for the user to name its read function. */
interface PendingFile {
  fileName: string;
  text: string;
  columns: string[];
  functionName: string;
}

interface InputFileButtonProps {
  files: readonly InputFile[];
  onAdd(fileName: string, text: string, functionName: string): Promise<void>;
  onError(reason: unknown): void;
}

/** A button that adds an input file from an example CSV once the user names its read function. */
export function InputFileButton({ files, onAdd, onError }: InputFileButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<PendingFile>();

  const choose = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = inputFileFromCsv(file.name, text);
      setPending({ fileName: file.name, text, columns: parsed.columns.map((column) => column.header), functionName: parsed.functionName });
    } catch (reason) {
      onError(reason);
    }
  };

  const close = () => {
    setPending(undefined);
    requestAnimationFrame(() => addRef.current?.focus());
  };

  return (
    <>
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept=".csv,text/csv"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void choose(file);
        }}
      />
      <button
        ref={addRef}
        className="icon-button input-file-add"
        type="button"
        aria-label="Input file"
        title="Add an input file from an example CSV, which the automation asks for each time it runs"
        onClick={() => inputRef.current?.click()}
      >
        <FileUp size={16} strokeWidth={2} aria-hidden="true" />
      </button>
      {pending && (
        <FunctionNamePrompt
          key={pending.fileName}
          pending={pending}
          files={files}
          onAdd={(functionName) => onAdd(pending.fileName, pending.text, functionName).then(close)}
          onCancel={close}
        />
      )}
    </>
  );
}

/** The draft's input files, each with its read function and columns, shown across the top of the flowchart. */
export function InputFilesBanner({ files, onRemove, readOnly = false }: {
  files: readonly InputFile[];
  onRemove(file: InputFile): void;
  /** Shows the files without removing any. */
  readOnly?: boolean;
}) {
  if (files.length === 0) return null;
  return (
    <section className="input-files" aria-label="Input files">
      {files.map((file) => (
        <div key={file.functionName} className="input-file">
          <div className="input-file-head">
            <FileSpreadsheet className="input-file-icon" size={15} strokeWidth={1.9} aria-hidden="true" />
            <span className="input-file-name" title={file.fileName}>{file.fileName}</span>
            <code className="input-file-function">{file.functionName}()</code>
            {!readOnly && (
              <button
                className="input-file-remove"
                type="button"
                aria-label={`Remove ${file.fileName}`}
                title="Remove"
                onClick={() => onRemove(file)}
              >
                <X size={12} strokeWidth={2.2} />
              </button>
            )}
          </div>
          <ul className="input-file-columns" aria-label={`Columns of ${file.fileName}`}>
            {file.columns.map((column, index) => <li key={index} className="input-file-column">{column.header}</li>)}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** Asks for the name of a new input file's read function, starting from the one named after the file. */
function FunctionNamePrompt({ pending, files, onAdd, onCancel }: {
  pending: PendingFile;
  files: readonly InputFile[];
  onAdd(functionName: string): Promise<void>;
  onCancel(): void;
}) {
  const [functionName, setFunctionName] = useState(pending.functionName);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
    nameRef.current?.select();
  }, []);

  const name = functionName.trim();
  const problem = inputFileFunctionProblem(name);
  const replaced = files.find((file) => file.functionName === name);
  const message = error ?? problem;

  return (
    <form
      className="input-file-prompt"
      aria-label={`Name the function that reads ${pending.fileName}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (problem !== undefined || adding) return;
        setAdding(true);
        setError(undefined);
        onAdd(name).catch((reason: unknown) => {
          setError(reason instanceof Error ? reason.message : String(reason));
          setAdding(false);
        });
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onCancel();
      }}
    >
      <FileSpreadsheet className="input-file-prompt-icon" size={16} strokeWidth={1.9} aria-hidden="true" />
      <label className="input-file-prompt-field">
        <span className="input-file-prompt-label">
          Read <strong>{pending.fileName}</strong> with
        </span>
        <span className="input-file-prompt-input">
          <input
            ref={nameRef}
            aria-label="Function name"
            aria-invalid={message !== undefined}
            aria-describedby="input-file-prompt-note"
            spellCheck={false}
            autoComplete="off"
            value={functionName}
            onChange={(event) => {
              setFunctionName(event.target.value);
              setError(undefined);
            }}
          />
          <code aria-hidden="true">()</code>
        </span>
      </label>
      <p id="input-file-prompt-note" className={`input-file-prompt-note${message !== undefined ? ' is-error' : ''}`}>
        {message ?? (replaced
          ? `Replaces the example for ${replaced.fileName}.`
          : `Columns: ${pending.columns.join(', ')}`)}
      </p>
      <div className="input-file-prompt-actions">
        <button className="button is-small" type="button" onClick={onCancel}>Cancel</button>
        <button className="button is-small is-primary" type="submit" disabled={problem !== undefined || adding}>
          {replaced ? 'Replace' : 'Add'}
        </button>
      </div>
    </form>
  );
}
