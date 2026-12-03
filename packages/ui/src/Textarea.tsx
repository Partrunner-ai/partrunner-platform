import {
  forwardRef,
  useId,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { FormField } from './FormField';
import type { InputSize } from './Input';

export type TextareaSize = InputSize;

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Amber caution, not an error: no alert role, no `aria-invalid`. `error` wins. */
  warning?: ReactNode;
  textareaSize?: TextareaSize;
  /** `'none'` removes the drag handle. `both` and `horizontal` are not offered: they break the width contract. */
  resize?: 'vertical' | 'none';
  fullWidth?: boolean;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  {
    label,
    hint,
    error,
    warning,
    textareaSize = 'md',
    resize = 'vertical',
    fullWidth = false,
    containerClassName,
    className,
    id,
    disabled,
    required,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hasField = label !== undefined || hint !== undefined ||
    error !== undefined ||
    warning !== undefined;
  const control = (
    <textarea
      ref={ref}
      id={textareaId}
      className={[
        'pr-textarea',
        `pr-textarea--${textareaSize}`,
        fullWidth ? 'pr-textarea--block' : null,
        resize === 'none' ? 'pr-textarea--resize-none' : null,
        rest.readOnly ? 'pr-textarea--readonly' : null,
        !hasField ? containerClassName : null,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      disabled={disabled}
      required={required}
      {...rest}
    />
  );

  if (hasField) {
    return (
      <FormField
        label={label}
        hint={hint}
        error={error}
        warning={warning}
        required={required}
        disabled={disabled}
        fullWidth={fullWidth}
        controlId={textareaId}
        className={containerClassName}
      >
        {control}
      </FormField>
    );
  }

  return control;
});
