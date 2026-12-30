/**
 * The one shell icon-library member this plugin consumes.
 *
 * The plugin is authored outside the DSH checkout, so it declares the exact
 * module surface it calls. At runtime the browser module table answers
 * `@deepseek-ai/dsh-client-ui-primitives/client` from the shell's own
 * `immediately` ui-primitives row (see `tsdown.config.ts`'s `neverBundle`).
 */
declare module '@deepseek-ai/dsh-client-ui-primitives/client' {
  import type * as React from 'react'

  export interface IconProps {
    /** Square edge in pixels. */
    size?: number
    className?: string
  }

  export const IconEyeOutlineRegular: (props: IconProps) => React.JSX.Element
}
