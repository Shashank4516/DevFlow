import React from "react";

interface AuthFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  /** Read out by screen readers; on screen the placeholder says it. */
  label: string;
  error?: string;
}

/** One text box on the sign-in pages, with its error underneath. */
const AuthField = React.forwardRef<HTMLInputElement, AuthFieldProps>(({ id, label, error, ...input }, ref) => (
  <div>
    <label className="visually-hidden" htmlFor={id}>
      {label}
    </label>
    <input
      ref={ref}
      id={id}
      className="auth-pill auth-pill--input"
      placeholder={label}
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-error` : undefined}
      {...input}
    />
    {error && (
      <p className="auth-card__error" id={`${id}-error`}>
        {error}
      </p>
    )}
  </div>
));
AuthField.displayName = "AuthField";

export default AuthField;
