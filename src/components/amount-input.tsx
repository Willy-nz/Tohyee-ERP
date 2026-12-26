"use client";

import { type InputHTMLAttributes, useEffect, useId, useRef, useState } from "react";
import { couldBecomeAmount, normaliseTypedAmount, typedAmountProblem } from "@/lib/money/typed-amount";
import styles from "./amount-input.module.css";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: string;
  /** Gets the plain amount ("1250.50" for "$1,250.50"), or what was typed when it isn't one. */
  onChange: (value: string) => void;
  /** False where only zero and up make sense. */
  negative?: boolean;
};

/**
 * The box for an amount, quantity or price. Takes "$1,250.50" as people
 * type and paste it, and says beside the box when it isn't a number, rather
 * than when the form is saved.
 */
export function AmountInput({ value, onChange, negative = true, onBlur, "aria-describedby": describedBy, ...rest }: Props) {
  const [typed, setTyped] = useState(value);
  const [left, setLeft] = useState(true);
  const problemId = useId();
  const ref = useRef<HTMLInputElement>(null);
  // What's typed is shown while it still means `value`; otherwise something else set the amount.
  const shown = normaliseTypedAmount(typed) === value.trim() ? typed : value;
  const problem = typedAmountProblem(shown, { negative });
  const marked = problem !== null && (left || !couldBecomeAmount(shown) || (negative === false && shown.includes("-")));

  useEffect(() => {
    ref.current?.setCustomValidity(problem ?? "");
  }, [problem]);

  return (
    <>
      <input
        {...rest}
        ref={ref}
        inputMode="decimal"
        value={shown}
        aria-invalid={marked || undefined}
        aria-describedby={[describedBy, marked ? problemId : null].filter(Boolean).join(" ") || undefined}
        onChange={(event) => {
          setLeft(false);
          setTyped(event.target.value);
          onChange(normaliseTypedAmount(event.target.value));
        }}
        onBlur={(event) => {
          setLeft(true);
          setTyped(value);
          onBlur?.(event);
        }}
      />
      {marked ? (
        <span id={problemId} role="alert" className={styles.problem}>
          {problem}
        </span>
      ) : null}
    </>
  );
}
