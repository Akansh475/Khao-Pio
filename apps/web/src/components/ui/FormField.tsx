import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import './FormField.css';

interface SharedFieldProps {
  id?: string;
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  optionalText?: string;
}

type InputFieldProps = SharedFieldProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
    multiline?: false;
    suffixAction?: ReactNode;
  };

type TextareaFieldProps = SharedFieldProps &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> & {
    multiline: true;
    suffixAction?: undefined;
  };

export type FormFieldProps = InputFieldProps | TextareaFieldProps;

export function FormField(props: FormFieldProps) {
  const generatedId = useId();
  const fieldId = props.id ?? generatedId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;

  const describedBy = [
    props.hint ? hintId : null,
    props.error ? errorId : null
  ]
    .filter(Boolean)
    .join(' ');

  const {
    label,
    hint,
    error,
    required,
    optionalText,
    multiline,
    suffixAction,
    className = '',
    ...rest
  } = props;

  return (
    <div className={`sc-field ${className}`.trim()}>
      <div className="sc-field__label-row">
        <label htmlFor={fieldId} className="sc-field__label">
          {label}
        </label>
        {optionalText ? (
          <span className="sc-field__required">{optionalText}</span>
        ) : required ? (
          <span className="sc-field__required" aria-hidden="true">
            Required
          </span>
        ) : null}
      </div>

      {multiline ? (
        <textarea
          id={fieldId}
          className="sc-field__textarea"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy || undefined}
          required={required}
          {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)}
        />
      ) : (
        <div className="sc-field__control-wrap">
          <input
            id={fieldId}
            className={`sc-field__input ${suffixAction ? 'sc-field__input--with-action' : ''}`.trim()}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy || undefined}
            required={required}
            {...(rest as InputHTMLAttributes<HTMLInputElement>)}
          />
          {suffixAction ? <div className="sc-field__suffix">{suffixAction}</div> : null}
        </div>
      )}

      {hint ? (
        <span id={hintId} className="sc-field__hint">
          {hint}
        </span>
      ) : null}

      {error ? (
        <span id={errorId} className="sc-field__error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
