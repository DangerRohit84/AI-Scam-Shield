import {
  cloneElement,
  forwardRef,
  type HTMLAttributes,
  type ReactElement,
} from "react";

type DescribedControlProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

export type FieldProps = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactElement<DescribedControlProps>;
};

function classes(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

function describedBy(
  child: ReactElement<DescribedControlProps>,
  hintId: string | undefined,
  errorId: string | undefined,
): string | undefined {
  const ids = [
    child.props["aria-describedby"],
    hintId,
    errorId,
  ].filter((value): value is string => value !== undefined && value.length > 0);

  if (ids.length === 0) {
    return undefined;
  }

  return [...new Set(ids.join(" ").split(/\s+/u))].join(" ");
}

/** Visible label + optional hint/error, wired to one native form control. */
export const Field = forwardRef<HTMLDivElement, FieldProps>(function Field(
  { id, label, hint, error, children, className, ...rest },
  ref,
) {
  const hintId = hint === undefined ? undefined : `${id}-hint`;
  const errorId = error === undefined ? undefined : `${id}-error`;
  const description = describedBy(children, hintId, errorId);
  const controlProps: DescribedControlProps = { id };

  if (description !== undefined) {
    controlProps["aria-describedby"] = description;
  }
  if (error !== undefined) {
    controlProps["aria-invalid"] = true;
  }

  return (
    <div
      {...rest}
      ref={ref}
      className={classes("field", error !== undefined && "field-invalid", className)}
    >
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {hint === undefined ? null : (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
      {cloneElement(children, controlProps)}
      {error === undefined ? null : (
        <p id={errorId} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
});
