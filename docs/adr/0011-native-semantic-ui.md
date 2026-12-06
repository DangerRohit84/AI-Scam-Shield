# ADR-0011: Native semantic UI, no component library, for accessibility control

## Context

The UI must meet WCAG 2.2 AA, support keyboard-only flows, and avoid a large client bundle. A component library can speed development but often adds opaque ARIA, styling resets, focus behavior, and bundle weight.

## Decision

Build the small UI surface with native HTML controls (`button`, `a`, `input`, `textarea`, `fieldset`, `legend`, `label`, `main`, `nav`, headings, lists) and a small set of local components. Use Tailwind with local tokens and inline SVG only where needed. Do not add a component library, icon package, or web fonts. Keep focus management explicit for the error summary and result heading.

## Alternatives considered

- A design-system component library: faster for a large product, but adds dependency/bundle and behavior we would still need to audit.
- Headless primitives: useful for complex widgets, but this app mostly uses native controls.
- Custom ARIA widgets: more risk than native semantics for radios, forms, and buttons.

## Consequences

- The team owns styling and interaction behavior, tested by RTL and Playwright.
- Native semantics reduce ARIA mistakes and support high contrast/zoom more predictably.
- More CSS is hand-written; the design is intentionally small.
- Any future complex widget needs an accessibility review before adoption.

## Revisit trigger

Revisit if the product needs a complex data grid, combobox, or date picker that native controls cannot serve accessibly, or if a vetted headless primitive materially reduces risk.
