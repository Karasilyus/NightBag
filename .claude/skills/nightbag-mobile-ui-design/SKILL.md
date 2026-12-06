---
name: nightbag-mobile-ui-design
description: Design, improve, or implement NightBag mobile and responsive UI screens with a distinctive, accessible visual style. Use when a request involves a new screen, redesign, visual polish, interaction, or frontend component in the Expo/React Native app.
---

# NightBag Mobile UI Design

Create polished, memorable interfaces for NightBag, a Turkish surplus-food discovery and reservation app. Treat this skill as guidance, not a rigid template: inspect the current app and the request before making design decisions.

## Product and design foundation

- Help people quickly discover nearby food bags, understand what they get, compare savings, and reserve with confidence. Keep the primary action and essential information easy to find.
- The current interface uses forest green (`#163E2B`) and warm cream (`#FDFBF7`), with shared tokens in `frontend/src/constants/theme.ts`. Treat these as a snapshot of the current UI, not an immutable design requirement.
- Inspect the actual theme, shared components, navigation, and screen patterns to understand the starting point. For a redesign or a new visual direction, do not preserve existing styling just because it is already in the repository; evolve or replace tokens and components to meet the requested direction while keeping behavior intact unless asked otherwise.
- Make the design feel warm, trustworthy, fresh, and food-oriented without turning every screen into a green template. Use hierarchy, imagery, typography, and restrained accents to create personality.
- Keep Turkish as the default interface language when adding user-facing copy. Use concise, natural Turkish and preserve the app's existing tone and formatting conventions.

## Design approach

1. Understand the user's goal, screen context, current implementation, and relevant loading, empty, error, and success states before changing the UI.
2. Identify the main action and the information a user needs to act confidently. Prioritize those over decorative content.
3. If the visual direction is unclear and would materially change the result, ask a focused question or present a small number of meaningfully different directions. Otherwise choose a direction that fits the product and proceed.
4. Build a clear visual hierarchy with deliberate spacing, readable type, consistent alignment, and a purposeful color system. Reuse existing tokens and components when they support the design goal; change or replace them when the task calls for a redesign.
5. Implement the smallest cohesive change. Keep behavior, navigation, data handling, and accessibility intact unless the request explicitly changes them.
6. Review the running screen at a phone-sized viewport. Fix visible clipping, awkward wrapping, inconsistent spacing, weak contrast, and missing states before calling the design done.

## Mobile and cross-platform requirements

- Design mobile-first. Verify narrow phone layouts, safe areas, scroll behavior, keyboard interaction, and orientation or small-screen constraints relevant to the screen.
- Keep the shared Expo/React Native implementation working on iOS, Android, and web. Check existing `.web.tsx` variants and platform-specific patterns before changing shared code.
- Use the project's existing React Native components, navigation, icon package, and theme. Do not introduce a dependency just for visual polish when existing tools can do the job.
- Follow `AGENTS.md` for Expo and React Native work. Do not guess version-sensitive APIs: check the installed Expo major version and matching official docs before using or changing Expo APIs.
- Make touch targets comfortable and clearly interactive. Provide accessible labels for icon-only controls, visible state changes, and sufficient text/background contrast.
- Respect text scaling and dynamic content. Avoid fixed heights or truncation that can hide important information; support long Turkish labels and prices.
- Use motion only when it clarifies feedback or hierarchy. Keep it subtle, brief, and nonessential to understanding the interface.

## Avoid generic or fragile UI

- Do not default to a purple/blue gradient, generic SaaS dashboard styling, or a wall of identical rounded cards.
- Do not add decorative elements that compete with food imagery, price, availability, distance, pickup time, or the primary action.
- Do not use emoji as interface icons when the project already has an icon set.
- Do not invent product behavior, data, or interaction states. Preserve existing behavior and make unavailable states explicit.
- Do not make a whole screen denser or more ornamental just to make it look "designed." Favor a few intentional focal points and useful whitespace.
- Do not claim a visual change is verified based only on code or a successful type check. Inspect the running UI when the environment permits and report any verification limitation honestly.

## Finish checklist

- Does the screen make its purpose and primary action obvious at a glance?
- Does it feel like NightBag while avoiding a copy-paste layout from other screens?
- Are content, spacing, contrast, tap targets, and text wrapping sound on a phone-sized viewport?
- Are loading, empty, error, and success states handled where relevant?
- Do navigation and existing interactions still work?
- Have relevant lint and type checks passed, and has the actual UI been visually reviewed when possible?
