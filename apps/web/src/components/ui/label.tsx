import * as React from "react"

export function Label({
  className,
  htmlFor,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={className}
      htmlFor={htmlFor}
      {...props}
    />
  )
}
