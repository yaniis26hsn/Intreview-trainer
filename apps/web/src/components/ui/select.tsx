import * as React from "react"
import * as SelectPrimitive from "@radix-ui/react-select"

const Select = SelectPrimitive.Root

const SelectGroup = SelectPrimitive.Group

const SelectValue = SelectPrimitive.Value

const SelectTrigger = SelectPrimitive.Trigger

const SelectContent = SelectPrimitive.Content

const SelectLabel = SelectPrimitive.Label

const SelectSeparator = SelectPrimitive.Separator

const SelectItem = SelectPrimitive.Item

const SelectItemIndicator = SelectPrimitive.ItemIndicator

type SelectProps = React.ComponentProps<typeof SelectPrimitive.Root>

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectSeparator,
  SelectItem,
  SelectItemIndicator,
  type SelectProps,
}
