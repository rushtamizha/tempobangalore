"use client";
import { useFormStatus } from "react-dom";
import { Button } from "./button";

/** Submit button for server-action forms: shows the spinner while the action runs. */
export function SubmitButton(props: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return <Button type="submit" {...props} loading={pending || props.loading} />;
}
