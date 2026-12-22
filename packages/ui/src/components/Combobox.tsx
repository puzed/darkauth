import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { cx } from "../cx";
import { Button } from "./Button";
import styles from "./Combobox.module.css";
import { useFieldControl } from "./Field";
import fieldStyles from "./Field.module.css";
import menuStyles from "./Menu.module.css";

export type ComboboxOption = { value: string; label: string; detail?: string };

export function Combobox({
  value,
  onValueChange,
  options,
  placeholder = "Select an option",
  selectedLabel,
  searchLabel = "Search",
  emptyLabel = "Nothing matches",
  search,
  onSearchChange,
  onOpenChange,
  loading,
  onLoadMore,
  disabled,
  ...props
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  selectedLabel?: string;
  searchLabel?: string;
  emptyLabel?: string;
  search?: string;
  onSearchChange?: (search: string) => void;
  onOpenChange?: (open: boolean) => void;
  loading?: boolean;
  onLoadMore?: () => void;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = selectedLabel || options.find((option) => option.value === value)?.label;

  const changeOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  return (
    <Popover.Root open={open} onOpenChange={changeOpen} modal>
      <Popover.Trigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          {...props}
          {...useFieldControl(props)}
          className={cx("da-form-input", fieldStyles.control, menuStyles.selectTrigger)}
        >
          <span className={cx(styles.value, !selected && styles.placeholder)}>
            {selected || placeholder}
          </span>
          <ChevronsUpDown size={16} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          aria-label={searchLabel}
          className={cx(menuStyles.content, styles.content)}
        >
          <Command shouldFilter={!onSearchChange} label={searchLabel}>
            <Command.Input
              value={search}
              onValueChange={onSearchChange}
              placeholder={searchLabel}
              className={cx(fieldStyles.control, styles.search)}
            />
            <Command.List className={styles.list}>
              <Command.Empty className={styles.empty}>
                {loading ? "Loading" : emptyLabel}
              </Command.Empty>
              {options.map((option) => (
                <Command.Item
                  key={option.value}
                  value={option.value}
                  keywords={[option.label, option.detail ?? ""]}
                  onSelect={() => {
                    onValueChange(option.value);
                    changeOpen(false);
                  }}
                  className={cx(menuStyles.item, styles.item)}
                >
                  <span className={styles.itemText}>
                    {option.label}
                    {option.detail && <small>{option.detail}</small>}
                  </span>
                  {option.value === value && <Check aria-hidden="true" />}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
          {onLoadMore && (
            <Button variant="ghost" size="compact" fullWidth loading={loading} onClick={onLoadMore}>
              Load more
            </Button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
