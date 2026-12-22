import { element } from "../dom.ts";

export type SegmentOption = readonly [string | number, string];

// Every choice stays in sight and takes one press. Native radio buttons
// bring the arrow keys, form data and the disabled state of a fieldset.
export function segments(
  id: string,
  label: string,
  options: readonly SegmentOption[],
  value: string | number = options[0][0],
  name = id,
) {
  return (
    `<fieldset class="segments" id="${id}" aria-label="${label}">` +
    options
      .map(
        ([key, text]) =>
          `<label><input type="radio" name="${name}" value="${key}"` +
          `${String(key) === String(value) ? " checked" : ""}><span>${text}</span></label>`,
      )
      .join("") +
    "</fieldset>"
  );
}
export function segment(id: string) {
  const group = element(HTMLFieldSetElement, "#" + id);
  const inputs = () =>
    group.querySelectorAll<HTMLInputElement>('input[type="radio"]');
  return {
    group,
    get value(): string {
      return [...inputs()].find((input) => input.checked)?.value ?? "";
    },
    set value(next: string | number) {
      for (const input of inputs())
        if (input.value === String(next)) input.checked = true;
    },
  };
}
