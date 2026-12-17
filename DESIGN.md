---
name: Discord-Utils
description: A personal Discord toolkit that looks and feels like a second Discord client.
colors:
  blurple: '#5865f2'
  blurple-hover: '#6974f4'
  blurple-pressed: '#4752c4'
  blurple-edge: '#3a42a8'
  blurple-soft: '#949cf7'
  lavender-signal: '#b39aff'
  success-green: '#23a55a'
  online-zest: '#22ff73'
  danger-red: '#f23f43'
  danger-text: '#f27474'
  void-black: '#000000'
  canvas: '#16171d'
  rail: '#121318'
  well: '#111116'
  card: '#111216'
  raised: '#181920'
  field: '#19191d'
  selected: '#24252e'
  text-header: '#f2f3f5'
  text-strong: '#dbdee1'
  text-body: '#b5bac1'
  text-muted: '#949ba4'
  text-faint: '#80848e'
  text-chrome: '#867e8e'
typography:
  display:
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif'
    fontSize: 'clamp(2.5rem, 6vw, 4rem)'
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: '-0.04em'
  headline:
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif'
    fontSize: 'clamp(2rem, 4.5vw, 3rem)'
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: '-0.035em'
  title:
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: '-0.03em'
  title-sm:
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif'
    fontSize: '20px'
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: '-0.02em'
  body:
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif'
    fontSize: '13.5px'
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: '0em'
  body-lg:
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: '0em'
  label:
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif'
    fontSize: '11px'
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: '0.08em'
  badge:
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif'
    fontSize: '10px'
    fontWeight: 600
    lineHeight: 1
    letterSpacing: '0.04em'
  mono:
    fontFamily: 'Geist Mono, ui-monospace, SFMono-Regular, Menlo, monospace'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: '0em'
rounded:
  xs: '4px'
  sm: '6px'
  md: '8px'
  lg: '10px'
  xl: '12px'
  2xl: '16px'
  full: '9999px'
spacing:
  xs: '4px'
  sm: '8px'
  md: '16px'
  lg: '24px'
  xl: '40px'
  section: '96px'
components:
  button-primary:
    backgroundColor: '{colors.blurple}'
    textColor: '{colors.text-header}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    padding: '0 16px'
    height: '36px'
  button-primary-hover:
    backgroundColor: '{colors.blurple-hover}'
  button-neutral:
    backgroundColor: 'rgba(255, 255, 255, 0.06)'
    textColor: '{colors.text-header}'
    rounded: '{rounded.sm}'
    padding: '0 16px'
    height: '36px'
  button-neutral-hover:
    backgroundColor: 'rgba(255, 255, 255, 0.09)'
  button-danger:
    backgroundColor: 'rgba(242, 63, 67, 0.16)'
    textColor: '#ffb3b5'
    rounded: '{rounded.sm}'
    padding: '0 16px'
    height: '36px'
  button-lg:
    padding: '0 20px'
    height: '40px'
  input:
    backgroundColor: '{colors.field}'
    textColor: '{colors.text-header}'
    typography: '{typography.mono}'
    rounded: '{rounded.md}'
    padding: '0 16px'
    height: '44px'
  nav-item:
    textColor: '#aba6b8'
    typography: '{typography.body}'
    rounded: '{rounded.lg}'
    padding: '0 10px 0 14.5px'
    height: '40px'
  nav-item-active:
    backgroundColor: '{colors.selected}'
    textColor: '{colors.text-header}'
  chip-new:
    backgroundColor: '{colors.blurple}'
    textColor: '{colors.text-header}'
    typography: '{typography.badge}'
    rounded: '{rounded.full}'
    padding: '2px 8px'
  card:
    backgroundColor: '{colors.card}'
    rounded: '{rounded.xl}'
    padding: '16px'
  segmented-control:
    backgroundColor: '#111218'
    rounded: '{rounded.xl}'
    padding: '4px'
  modal:
    backgroundColor: '{colors.raised}'
    rounded: '{rounded.2xl}'
    padding: '24px'
    width: '440px'
---

# Design System: Discord-Utils

## Overview

**Creative North Star: "The Second Client"**

Discord-Utils should feel like a room you walk into from Discord without noticing the door. The workspace borrows Discord's own visual grammar: its blurple, its cool grey text ramp, its borderless tonal panels, and its replicas of real Discord surfaces (quest cards, chat messages, embeds, the account switcher). Users already know how to read this interface, so the system spends its ambition on fidelity and precision rather than novelty.

Density is app-like and compact: 13 to 14px body text, 36px controls, 40px nav rows, tight 4 to 16px internal gaps. Depth comes from stepped dark tones, never from borders or decorative effects. Color is rationed: blurple marks the one thing to do next, lavender marks focus and live selection, and green and red only report status. The marketing page is the one place the system raises its voice, using a pure black ground, a starfield, a looping Discord video and large tight display type, but it still speaks with the same buttons and the same blurple.

The previous hairline-grid world (1px rails, corner ticks, iridescent gradient-border buttons, violet light-ray stages) is retired and no longer used anywhere.

**Key Characteristics:**

- Discord-native dark UI: blurple primary, cool grey text ramp, tonal surfaces.
- Borderless panels separated by tone steps of a few percent lightness.
- Tactile buttons with a 2px bottom edge that lifts on hover and presses flat on click.
- Geist for everything, Geist Mono for IDs, tokens, timestamps and code.
- Faithful replicas of Discord surfaces wherever the tool previews Discord output.

## Colors

A near-monochrome cool-charcoal ramp carrying one saturated brand blue, one lavender signal and two status hues.

### Primary

- **Discord Blurple** (`blurple`): the primary action on every screen (Sign in, Watch, Complete, Save), the "New" chip, unread counts, and the highlighted half of landing headlines. Hover lifts to **Blurple Lift** (`blurple-hover`), the bottom edge of the button is **Blurple Edge** (`blurple-edge`), and pressed or selected solid fills use **Blurple Pressed** (`blurple-pressed`).
- **Soft Blurple** (`blurple-soft`): quest titles and in-text Discord links, matching Discord's own link-on-dark tone.

### Secondary

- **Lavender Signal** (`lavender-signal`): keyboard focus rings, the sidebar resize handle while hovered or dragged, and the unread dot on collapsed nav groups. It is the system's "you are here / you are touching this" color, never a fill for actions.

### Tertiary

- **Status Green** (`success-green`): completed quests, success toasts, connected states.
- **Online Zest** (`online-zest`): live/online indicators and active-run pulses only.
- **Danger Red** (`danger-red`) with **Danger Text** (`danger-text`): destructive buttons, failed runs, error copy. Danger fills are always tinted (16% alpha), never solid red.

### Neutral

- **Void Black** (`void-black`): landing and login page ground only, so the starfield and hero video read as space.
- **Canvas** (`canvas`): dashboard body, header chrome at 90% with a 12px blur.
- **Rail** (`rail`): sidebar, profile panel, session error card. The base "panel" tone.
- **Well** (`well`) and **Card** (`card`): quest cards, inset wells, compact inputs. One step below Rail.
- **Raised** (`raised`): modals, popovers, menus, media fallbacks. One step above Rail.
- **Field** (`field`): full-size text inputs; brightens to `#1e1e23` on focus.
- **Selected** (`selected`): the active nav row.
- **Text ramp:** Header (`text-header`) for titles and button labels, Strong (`text-strong`) for primary reading text, Body (`text-body`) for descriptions, Muted (`text-muted`) for metadata, Faint (`text-faint`) for icons and disabled hints.
- **Chrome Mauve** (`text-chrome`): a warmer muted grey used by the workspace's own chrome (sidebar labels, overview metadata, page eyebrows). Inside Discord-replica components use the cool ramp instead.

### Named Rules

**The One Blurple Rule.** Each screen region has at most one solid blurple control. Secondary actions use the neutral button, never a second blurple one.

**The Lavender Is Not A Button Rule.** Lavender marks focus and live manipulation. It never fills a button, chip or badge.

**The Cool Inside, Warm Outside Rule.** Discord replicas (quest cards, chat, embeds, account modal) use the cool grey ramp. Workspace chrome may use Chrome Mauve. Never mix the two greys inside one component.

## Typography

**Display Font:** Geist (with ui-sans-serif, system-ui)
**Body Font:** Geist (with ui-sans-serif, system-ui)
**Label/Mono Font:** Geist Mono (with ui-monospace, SFMono-Regular, Menlo)

**Character:** One neutral grotesque doing every job, tightened hard at display sizes and left neutral at reading sizes. Mono appears only where the content is machine-shaped: Discord IDs, usernames, tokens, timestamps, JSON.

### Hierarchy

- **Display** (600, `clamp(2.5rem, 6vw, 4rem)`, 1.05): landing hero h1 only, balanced wrapping, max about 36rem wide.
- **Headline** (600, `clamp(2rem, 4.5vw, 3rem)`, 1.1): landing section h2s. A trailing clause may switch to blurple.
- **Title** (500, 1.5rem rising to 1.875rem at `sm`, 1.2): dashboard page titles such as "Overview".
- **Title Small** (600, 20px, 1.25): modal and dialog titles.
- **Body** (400, 13.5 to 14px, 1.4): workspace reading text, nav labels, descriptions.
- **Body Large** (400, 16px, 1.625): landing paragraphs at 55 to 60% white, capped near 28rem.
- **Label** (500, 11px, uppercase, 0.08em): stat labels ("Member Since", "Discord ID") and section eyebrows.
- **Badge** (600, 10px, uppercase, 0.04em): "New" chips and tiny status pills.

### Named Rules

**The Tracking Follows Size Rule.** Display -0.04em, headline -0.035em, titles -0.02 to -0.03em, body 0, uppercase labels +0.04 to +0.08em. Never track body text.

**The Mono Means Machine Rule.** Use Geist Mono only for values a machine produced or will parse. Never for headings or prose.

## Layout

- **Landing:** centered `72rem` container with 24px side padding, sections 96px tall in padding, hero filling the viewport below the 72px header. Content is left-aligned inside the container; section heads pair a text block on the left with one neutral action on the right from `md` up.
- **Login:** one centered Rail card (max 27rem, 36px padding) on the black starfield, below the 72px header. No marketing art or product previews, and one button that goes straight to Discord.
- **Dashboard:** full-bleed app shell. Resizable sidebar (default 328px, min 220px, max 480px, collapses to 72px, width persisted), content column with 20/32/40px horizontal padding at base/`sm`/`lg` and 28 to 32px top padding. Below `lg` the sidebar becomes an off-canvas drawer (328px, max 88vw) behind a 56px top bar.
- **Rhythm:** 4px base. Common gaps: 4 and 8px inside controls, 16px inside cards, 24px between dashboard blocks, 48px between a landing section head and its grid.
- **Grids:** two-column card grids at `md`, six-column bento on the landing protection section at `lg` (3+3, then 2+2+2).

## Elevation & Depth

Depth is tonal. Panels sit flat on the canvas and are told apart by small lightness steps (Well, Card, Rail, Raised, Selected) rather than borders or shadows. Shadows exist only for things that genuinely float above the page, and they are deep, neutral black, never colored glows.

### Shadow Vocabulary

- **Modal** (`box-shadow: 0 24px 64px rgba(0, 0, 0, 0.78)`): dialogs above a 75% black backdrop with a 2px blur.
- **Popover** (`box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65)`): overflow menus and dropdowns.
- **Drawer** (`box-shadow: 16px 0 48px rgba(0, 0, 0, 0.6)`): the mobile sidebar.
- **Media legibility** (`box-shadow: 0 2px 10px rgba(0, 0, 0, 0.85)`): small text or badges sitting on banner art.
- **Button edge** (`box-shadow: 0 2px 0 <edge color>`): the tactile ledge under every button; not elevation, a physical affordance.

### Named Rules

**The Flat At Rest Rule.** Nothing on the page plane casts a shadow. If it does not float over other content, it gets a tone step instead.

**The No Hairline Rule.** Do not separate panels with 1px borders. A tinted ring (`inset 0 0 0 1px rgba(255,255,255,0.08)`) is allowed only on neutral buttons.

## Shapes

Softly rounded, scaled to size: small things get small radii, containers get larger ones.

- **4px:** kbd chips and tiny tags.
- **6px:** every button.
- **8px:** text inputs and small icon buttons.
- **10px:** nav rows, popover menus.
- **12px:** cards, segmented control tracks.
- **16px:** modals and the profile panel.
- **Full:** avatars, status dots, "New" chips, and round icon buttons laid over media.

Media inside a card clips to the card's top corners (one pixel less than the card radius). Gradients on banner art fade into the card tone so image and panel read as one surface.

## Components

### Buttons

Tactile and compact, borrowed from Discord's own controls.

- **Shape:** gently rounded (6px), 36px tall, 16px side padding; large variant 40px tall, 20px padding. Label 14px weight 500 with an optional 16px leading icon.
- **Primary:** Blurple fill, white label, Blurple Edge ledge underneath.
- **Neutral:** 6% white fill with an 8% white inset ring, near-white label. Used for every secondary action.
- **Danger:** 16% red tint, pink label, dark-red ledge; label turns white on hover.
- **Hover:** fill lightens one step, button rises 1px and the ledge grows to 3px (80ms).
- **Active:** drops 2px and the ledge disappears, so it reads as physically pressed.
- **Focus:** 1px Lavender Signal outline, 2px offset.
- **Disabled:** 55% opacity, no movement, not-allowed cursor.

### Chips

- **New chip:** solid Blurple pill, 10px uppercase semibold, 2px by 8px padding.
- **Count chip:** Blurple pill, at least 16px wide, tabular numbers.
- **Reward multiplier:** the one gradient pill (magenta to purple at 50%), reserved for replicating Discord's own quest boost badge.

### Cards / Containers

- **Corner Style:** 12px for cards, 16px for large panels.
- **Background:** Card or Rail tone; media areas fall back to Raised while loading.
- **Shadow Strategy:** none (see Flat At Rest).
- **Border:** none.
- **Internal Padding:** 16px on cards, 24 to 40px on large panels.
- **Hover (linked landing cards only):** rise 4px, banner image zooms to 1.04 over 700ms.

### Inputs / Fields

- **Style:** no border, Field fill, 8px radius, 44px tall, 16px padding, Geist Mono 14px when the value is an ID or token. Compact variant: Well fill, 36px tall, 6px radius, 11px mono.
- **Focus:** fill brightens to `#1e1e23` plus the global Lavender focus ring.
- **Error:** Danger Text helper line below the field; the field itself does not turn red.

### Navigation

- **Sidebar rows:** 40px tall, 10px radius, 13.5px medium label, 18px icon. Rest: `#aba6b8` label, `#757082` icon. Hover: 4.5% white wash. Active: Selected fill and white label and icon. Press: scale to 0.985.
- **Group headers:** 28px collapsible rows with a Lavender dot when a collapsed group hides the active page.
- **Landing header:** 72px, transparent, wordmark plus 14px links at 55% white, a single primary "Sign in" button on the right.
- **Mobile:** drawer slides in from the left over a blurred black backdrop.

### Segmented Control

A Well-toned track (12px radius, 4px padding) holding equal-width 36px tabs. A 9% white thumb slides between tabs over 300ms with the fluid ease. Active label white, inactive Faint brightening to Strong on hover.

### Modal

Raised panel, 16px radius, 440px max width, 24px padding, centered title and description, Modal shadow, enters with a 160ms rise-and-scale from 97.5%. Close button 32px at top right.

### Discord Replicas (signature)

Quest cards, chat messages, embeds, webhook previews and markdown previews reproduce Discord's real rendering: its grey ramp, Soft Blurple titles, round media controls on 55% black with blur, and Discord's own glyphs. Fidelity to Discord beats this system's own preferences inside a replica.

## Do's and Don'ts

### Do:

- **Do** keep one solid blurple action per region and make every other action a neutral button.
- **Do** separate surfaces by tone step (Well, Card, Rail, Raised, Selected) instead of borders.
- **Do** give every pressable element visible feedback within 100ms (lift on hover, press on active, or scale to 0.96 to 0.985 for icon buttons and rows).
- **Do** animate only transform, opacity and color, with `cubic-bezier(0.22, 1, 0.36, 1)` for movement, and turn movement off under `prefers-reduced-motion`.
- **Do** use Geist Mono for Discord IDs, usernames, tokens and timestamps.
- **Do** write sentence-case labels with a verb and an object ("Sign in with Discord", "Open Quests").
- **Do** pull new colors from the frontmatter tokens rather than adding fresh hex values.

### Don't:

- **Don't** bring back the retired hairline grid, corner ticks, iridescent gradient-border buttons or violet light-ray stages.
- **Don't** use Discord Blurple for anything that is not an action, a "New" chip or a deliberate headline accent.
- **Don't** fill buttons or chips with Lavender Signal.
- **Don't** add drop shadows to cards or panels that sit on the page plane.
- **Don't** use solid red fills; danger is always a tint.
- **Don't** use emojis in UI text or headings.
- **Don't** mix the cool Discord greys and Chrome Mauve inside one component.
