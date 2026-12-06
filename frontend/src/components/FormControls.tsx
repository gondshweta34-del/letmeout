import {
  useId,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Check, Eye, EyeOff, Lock } from 'lucide-react';

interface BaseFieldProps {
  label: string;
  required?: boolean;
  optionalTag?: boolean;
  hint?: string;
  error?: string;
  id?: string;
}

function FieldWrapper({
  id,
  label,
  required,
  optionalTag,
  hint,
  error,
  children,
}: BaseFieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-sm font-medium text-[#0F172A]"
        >
          {label}
          {required && (
            <span className="ml-1 text-[#DC2626]" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {optionalTag && (
          <span className="text-xs font-medium text-[#64748B]">Optional</span>
        )}
      </div>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-[#64748B]">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-[#DC2626]">
          {error}
        </p>
      )}
    </div>
  );
}

const baseInputClasses =
  'w-full min-h-[44px] rounded-lg border bg-white px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:border-[#1D4ED8] disabled:bg-[#F1F5F9] disabled:text-[#64748B]';

export type TextInputProps = BaseFieldProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>;

export function TextInput({
  id: providedId,
  label,
  required,
  optionalTag,
  hint,
  error,
  className = '',
  ...props
}: TextInputProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const describedBy = error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optionalTag={optionalTag}
      hint={hint}
      error={error}
    >
      <input
        id={id}
        required={required}
        aria-required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`${baseInputClasses} ${
          error ? 'border-[#DC2626]' : 'border-[#E2E8F0]'
        } ${className}`}
        {...props}
      />
    </FieldWrapper>
  );
}

export type DateTimeInputProps = TextInputProps;

export function DateTimeInput(props: DateTimeInputProps) {
  return <TextInput type="datetime-local" {...props} />;
}

export interface TextareaProps
  extends BaseFieldProps,
    Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  maxLength?: number;
}

export function Textarea({
  id: providedId,
  label,
  required,
  optionalTag,
  hint,
  error,
  maxLength,
  value,
  className = '',
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const currentLength = typeof value === 'string' ? value.length : 0;
  const describedBy = error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optionalTag={optionalTag}
      hint={hint}
      error={error}
    >
      <textarea
        id={id}
        required={required}
        aria-required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        maxLength={maxLength}
        value={value}
        className={`${baseInputClasses} min-h-[96px] py-2.5 ${
          error ? 'border-[#DC2626]' : 'border-[#E2E8F0]'
        } ${className}`}
        {...props}
      />
      {maxLength !== undefined && (
        <div className="text-right text-xs text-[#64748B]">
          {currentLength}/{maxLength}
        </div>
      )}
    </FieldWrapper>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectInputProps
  extends BaseFieldProps,
    Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  options: SelectOption[];
  placeholder?: string;
}

export function SelectInput({
  id: providedId,
  label,
  required,
  optionalTag,
  hint,
  error,
  options,
  placeholder,
  className = '',
  ...props
}: SelectInputProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const describedBy = error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optionalTag={optionalTag}
      hint={hint}
      error={error}
    >
      <select
        id={id}
        required={required}
        aria-required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`${baseInputClasses} ${
          error ? 'border-[#DC2626]' : 'border-[#E2E8F0]'
        } ${className}`}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    </FieldWrapper>
  );
}

export interface PasswordInputProps
  extends BaseFieldProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  showStrengthMeter?: boolean;
}

function evaluatePasswordRules(password: string) {
  return [
    { label: 'At least 10 characters', met: password.length >= 10 },
    { label: 'Includes letters & numbers', met: /[A-Za-z]/.test(password) && /\d/.test(password) },
  ];
}

export function PasswordInput({
  id: providedId,
  label,
  required,
  optionalTag,
  hint,
  error,
  showStrengthMeter = false,
  value = '',
  onChange,
  className = '',
  ...props
}: PasswordInputProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const [visible, setVisible] = useState(false);
  const strValue = typeof value === 'string' ? value : '';
  const rules = showStrengthMeter ? evaluatePasswordRules(strValue) : [];
  const metCount = rules.filter((r) => r.met).length;

  const describedBy = error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optionalTag={optionalTag}
      hint={hint}
      error={error}
    >
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          required={required}
          aria-required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          value={value}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange?.(e)}
          className={`${baseInputClasses} pr-11 ${
            error ? 'border-[#DC2626]' : 'border-[#E2E8F0]'
          } ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {showStrengthMeter && strValue.length > 0 && (
        <div className="mt-2 space-y-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
          <div className="flex gap-1.5" aria-hidden="true">
            <div
              className={`h-1.5 flex-1 rounded-full ${
                metCount >= 1 ? 'bg-[#1E3A8A]' : 'bg-[#CBD5E1]'
              }`}
            />
            <div
              className={`h-1.5 flex-1 rounded-full ${
                metCount >= 2 ? 'bg-[#16A34A]' : 'bg-[#CBD5E1]'
              }`}
            />
          </div>
          <ul className="space-y-1">
            {rules.map((rule) => (
              <li
                key={rule.label}
                className={`flex items-center gap-1.5 text-xs ${
                  rule.met ? 'font-medium text-[#166534]' : 'text-[#64748B]'
                }`}
              >
                <Check
                  className={`h-3.5 w-3.5 ${
                    rule.met ? 'text-[#16A34A]' : 'text-[#CBD5E1]'
                  }`}
                  aria-hidden="true"
                />
                <span>{rule.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </FieldWrapper>
  );
}

export interface ReadOnlyResolvedFieldProps {
  label: string;
  value: string | null;
  emptyText?: string;
  helperText?: string;
}

export function ReadOnlyResolvedField({
  label,
  value,
  emptyText = 'Select a branch to auto-resolve assigned HOD',
  helperText,
}: ReadOnlyResolvedFieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-[#0F172A]">{label}</span>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#475569]">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Auto-assigned
        </span>
      </div>
      <div
        className={`flex min-h-[44px] items-center rounded-lg border px-3.5 py-2 text-sm ${
          value
            ? 'border-[#CBD5E1] bg-[#F1F5F9] font-medium text-[#0F172A]'
            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
        }`}
      >
        {value ?? emptyText}
      </div>
      {helperText && <p className="text-xs text-[#64748B]">{helperText}</p>}
    </div>
  );
}
