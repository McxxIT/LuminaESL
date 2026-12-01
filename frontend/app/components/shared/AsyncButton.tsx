"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import Spinner from "./Spinner";
import { useAsyncAction } from "../../lib/hooks/useAsyncAction";

type AsyncButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> & {
  /** Work to run on click. It runs once; repeat clicks are ignored while it is in flight. */
  onAction: () => unknown | Promise<unknown>;
  /** Label shown while the action runs. Pass `null` to show only the spinner (icon buttons). */
  pendingLabel?: ReactNode;
  /** Set false for actions where a spinner would be noisy, e.g. a plain text toggle. */
  spinner?: boolean;
  children: ReactNode;
};

/**
 * Button that disables itself and shows a spinner while its async action runs.
 * Use it for row actions, downloads, and any click that hits a service.
 */
export default function AsyncButton({ onAction, pendingLabel, spinner = true, children, disabled, className, type = "button", ...rest }: AsyncButtonProps) {
  const { pending, run } = useAsyncAction(onAction);
  return <button
    {...rest}
    type={type}
    className={className}
    disabled={disabled || pending}
    aria-busy={pending || undefined}
    data-pending={pending || undefined}
    onClick={() => void run()}
  >
    {pending && spinner && <Spinner />}
    {(pending && pendingLabel === null ? null : pending && pendingLabel ? pendingLabel : children)}
  </button>;
}
