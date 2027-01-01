# Transitions

Recipes for interruptible transitions, press feedback, a shared spring, first-render behavior, theme switches and the reduced-motion fallback. Staged entrances and exits live in [enter-exit.md](enter-exit.md), and icon swaps in [icon-transitions.md](icon-transitions.md).

## Interruptible animations

| | CSS transitions | CSS keyframe animations |
| --- | --- | --- |
| **Behavior** | Interpolate toward the latest state | Run on a fixed timeline |
| **Interrupted** | Retarget mid-flight and reverse | Snap or restart from the beginning |
| **Use for** | Hover, toggle, open and close | Sequences that run once, such as enters and loading |

```css
/* Good: clicking again mid-animation reverses smoothly */
.drawer {
  transform: translateX(-100%);
  transition: transform 350ms ease-out;
}
.drawer.open {
  transform: translateX(0);
}

/* Bad: closing mid-animation snaps */
.drawer.open {
  animation: slideIn 350ms ease-out forwards;
}
```

## Scale on press

```css
.button {
  transition-property: scale;
  transition-duration: 150ms;
  transition-timing-function: ease-out;
}

.button:not(:disabled):active {
  scale: 0.96;
}
```

```tsx
// Tailwind
<button className="transition-transform duration-150 ease-out enabled:active:scale-[0.96]">
  Click me
</button>

// Motion
<motion.button
  whileTap={disabled ? undefined : { scale: 0.96 }}
  transition={{ duration: 0.15, ease: "easeOut" }}
  disabled={disabled}
>
  Click me
</motion.button>
```

`:enabled` never matches a link. A button that can render as `<a>` uses `:not(:disabled):active`, or `not-disabled:active:` in Tailwind 4.

### Static prop pattern

Where the button has no variant API to carry the opt-out, apply the scale class conditionally on a `static` prop:

```tsx
const tapScale = "enabled:active:scale-[0.96]";

type ButtonProps = React.ComponentProps<"button"> & { static?: boolean };

function Button({ static: isStatic, className, children, ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "transition-transform duration-150 ease-out",
        !isStatic && tapScale,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

// Usage
<>
  <Button>Click me</Button>          {/* scales on press */}
  <Button static>Submit</Button>     {/* no scale */}
</>
```

## One transition for the surface

`MotionConfig` sets the default transition for every `motion` element inside it. A child overrides it only where it differs, as a tab indicator at `0.4` does:

```tsx
<MotionConfig transition={{ type: "spring", duration: 0.3, bounce: 0 }}>
  <Dialog />
</MotionConfig>
```

## Skip animation on page load

The icon recipe in [icon-transitions.md](icon-transitions.md#motion) shows `initial={false}` used correctly. Check the component on a full page refresh before adding it.

```tsx
// Bad: initial={false} skips the staggered page enter
<AnimatePresence initial={false}>
  <motion.div initial="hidden" animate="visible" variants={...}>
    ...
  </motion.div>
</AnimatePresence>
```

## Suppress transitions on theme switch

Inject a stylesheet that turns off every transition, force a style flush so the new colors commit while it applies, then remove it after the next frame:

```tsx
"use client";

import { useEffect } from "react";

export function DisableThemeTransitions() {
  useEffect(() => {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");

    const handleChange = () => {
      const style = document.createElement("style");
      style.append(
        document.createTextNode(
          "*,*::before,*::after{transition:none !important}"
        )
      );
      document.head.append(style);

      void document.body.offsetHeight; // forces a synchronous style flush

      requestAnimationFrame(() => {
        requestAnimationFrame(() => style.remove());
      });
    };

    mql.addEventListener("change", handleChange);
    return () => mql.removeEventListener("change", handleChange);
  }, []);

  return null;
}
```

The new theme resolves while the override is still in the document, so no transition starts. The nested `requestAnimationFrame` removes the override only after that paint.

That covers the OS-level change. An in-app toggle needs the same steps around its own flip: apply the override, change the theme, flush and remove. `next-themes` ships this as `disableTransitionOnChange`.

## High-frequency motion

```css
/* Good: high-frequency hover gets a minimal transition */
.row:hover {
  background-color: var(--surface-hover);
  transition: background-color 100ms ease-out;
}

/* Bad: every hover replays a full entrance */
.row:hover .row-icon {
  animation: bounceIn 500ms;
}
```

## Reduced-motion fallback

The opacity fade runs for everyone, and movement, scale and blur join it only without the preference:

```css
.panel {
  transition: opacity 150ms ease-out;
}

@media (prefers-reduced-motion: no-preference) {
  .panel {
    transition-property: opacity, translate, scale, filter;
    transition-duration: 300ms;
  }
}
```

In Tailwind, prefix movement, scale and blur utilities with `motion-safe:`:

```tsx
<div
  className={cn(
    "transition-opacity duration-150 ease-out",
    "motion-safe:transition-[opacity,translate,scale,filter] motion-safe:duration-300",
    open
      ? "opacity-100 motion-safe:translate-y-0 motion-safe:blur-[0px]"
      : "opacity-0 motion-safe:translate-y-3 motion-safe:blur-[4px]",
  )}
/>
```

In Motion, wrap the app in `<MotionConfig reducedMotion="user">`. It turns off transform and layout animations under the preference and keeps opacity. Blur still runs there, so branch on `useReducedMotion()` where a recipe animates `filter`:

```tsx
<MotionConfig reducedMotion="user">{children}</MotionConfig>

function Panel() {
  const reduce = useReducedMotion();
  return (
    <motion.div
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, filter: "blur(4px)" }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    />
  );
}
```
