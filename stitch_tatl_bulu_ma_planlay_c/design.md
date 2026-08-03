---
name: Tatlı Buluşma
colors:
  surface: '#fff8f7'
  surface-dim: '#e7d6d6'
  surface-bright: '#fff8f7'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#fff0f0'
  surface-container: '#fceae9'
  surface-container-high: '#f6e4e4'
  surface-container-highest: '#f0dfde'
  on-surface: '#221919'
  on-surface-variant: '#4f4446'
  inverse-surface: '#382e2e'
  inverse-on-surface: '#feedec'
  outline: '#817476'
  outline-variant: '#d3c3c5'
  surface-tint: '#78555e'
  primary: '#78555e'
  on-primary: '#ffffff'
  primary-container: '#ffd1dc'
  on-primary-container: '#7a5761'
  inverse-primary: '#e7bbc6'
  secondary: '#74593f'
  on-secondary: '#ffffff'
  secondary-container: '#fed9b8'
  on-secondary-container: '#795d43'
  tertiary: '#60603e'
  on-tertiary: '#ffffff'
  tertiary-container: '#e1dfb4'
  on-tertiary-container: '#636340'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffd9e2'
  primary-fixed-dim: '#e7bbc6'
  on-primary-fixed: '#2d141c'
  on-primary-fixed-variant: '#5e3e47'
  secondary-fixed: '#ffdcbe'
  secondary-fixed-dim: '#e3c0a0'
  on-secondary-fixed: '#2a1704'
  on-secondary-fixed-variant: '#5a422a'
  tertiary-fixed: '#e6e5b9'
  tertiary-fixed-dim: '#cac99f'
  on-tertiary-fixed: '#1d1d03'
  on-tertiary-fixed-variant: '#484828'
  background: '#fff8f7'
  on-background: '#221919'
  surface-variant: '#f0dfde'
typography:
  display-lg:
    fontFamily: Quicksand
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Quicksand
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
  headline-lg-mobile:
    fontFamily: Quicksand
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  title-md:
    fontFamily: Quicksand
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  body-lg:
    fontFamily: Nunito Sans
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 26px
  body-md:
    fontFamily: Nunito Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-sm:
    fontFamily: Quicksand
    fontSize: 14px
    fontWeight: '700'
    lineHeight: 20px
rounded:
  sm: 0.5rem
  DEFAULT: 1rem
  md: 1.5rem
  lg: 2rem
  xl: 3rem
  full: 9999px
spacing:
  base: 8px
  container-padding: 24px
  element-gap: 16px
  section-margin: 40px
---

## Brand & Style
The brand personality is warm, inviting, and inherently "kawaii." It targets close friends and partners looking to organize low-pressure, delightful social gatherings. The emotional response is one of safety, comfort, and excitement—mimicking the feeling of receiving a handwritten note or a small gift.

The design style is a blend of **Soft Minimalism** and **Tactile Playfulness**. It utilizes heavy whitespace to keep the interface legible while employing "squishy" interactive elements that feel responsive and friendly. Subtle heart patterns and hand-drawn doodle accents should be used sparingly as background flourishes to reinforce the "cozy hangout" theme.

## Colors
The palette is built on a foundation of warmth. 
- **Primary (Pastel Pink):** Used for large surfaces and main brand moments.
- **Secondary (Warm Peach):** Used for secondary actions and categorical highlights.
- **Tertiary (Cream):** The primary background color, providing a softer alternative to pure white.
- **Accent (Deep Rose):** Reserved for high-priority calls to action, error states, and heart icons.
- **Neutral (Warm Cocoa):** Used for typography instead of black to maintain the soft aesthetic.

## Typography
The typography uses Turkish-ready rounded faces to maintain a friendly tone. **Quicksand** is used for headlines to provide a playful, geometric feel. **Nunito Sans** is used for body copy to ensure maximum legibility during longer interactions, such as reading proposal details.

- Use `display-lg` for welcome screens and celebratory headers.
- Use `title-md` for card titles and section headers.
- Ensure all text uses the Warm Cocoa neutral color to avoid harsh contrast.

## Layout & Spacing
This design system utilizes a **Fluid Grid** with generous inner padding to create a sense of "airiness." 
- **Mobile:** 4-column grid with 24px side margins.
- **Tablet/Desktop:** Max-width container of 800px to keep the experience intimate and focused.

Spacing should follow an 8px scale. Layouts should prioritize vertical stacking for easy one-handed "thumb" use on mobile devices.

## Elevation & Depth
Depth is created through **Ambient Shadows** and tonal layering. 
- **Soft Shadows:** Use very low opacity (10-15%) with a high blur radius and a slight pink/peach tint (`rgba(225, 29, 72, 0.1)`) rather than grey.
- **Tonal Layers:** Cards sit on the Cream background using Pastel Pink or White fills to denote interactive areas.
- **Active State:** When an element is pressed, it should appear to "sink" (reduce shadow) and scale down slightly (98%) to provide tactile feedback.

## Shapes
The shape language is dominated by high-radius curves. Most containers use `rounded-2xl` or `rounded-3xl` to eliminate any sharp edges. 
- **Buttons:** Fully pill-shaped (`rounded-full`).
- **Cards:** `24px` corner radius.
- **Inputs:** `16px` corner radius.
- **Doodles:** Icons and decorative elements should have a hand-drawn, slightly "imperfect" stroke quality.

## Components
- **Buttons (Ana Buton):** Deep Rose fill with White text. Use a "bouncy" CSS transition on hover/active states.
- **Proposal Cards (Öneri Kartları):** Cream or White background with a Soft Pink border. Includes a prominent heart-shaped "Evet" (Yes) button.
- **Chips (Etiketler):** Small, pill-shaped tags in Warm Peach with Cocoa text for categories like "Kahve," "Yemek," or "Sinema."
- **Input Fields:** Thick 2px border in Soft Pink. When focused, the border changes to Deep Rose and a small doodle icon appears.
- **Checkboxes:** Heart-shaped toggles instead of standard squares.
- **Balloons/Modals:** Use "Speech Bubble" pointers for tooltips to enhance the conversational nature of the app.